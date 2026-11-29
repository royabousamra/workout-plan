// ---------- saved state ----------
const STORE_KEY = "workoutPlan.v1";
const CLOUD_FLAG = STORE_KEY + ".cloud";
const UID_KEY = STORE_KEY + ".uid";
const UID_NAME_KEY = STORE_KEY + ".uname";
let storageOK = true;

function loadState(){
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? normState(JSON.parse(raw), PROGRAMS) : blankState();
  } catch (e) { storageOK = false; return blankState(); }
}
function writeLocal(){
  try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); }
  catch (e) { storageOK = false; $("nostore").hidden = false; }
}
// Every change goes through save(scope): scope can be "program", "active", "all", or omitted.
function save(scope){
  const now = Date.now();
  S.upd = now;
  if (scope === "program" || scope === "all") S.programUpd = now;
  if (scope === "active" || scope === "all") S.activeUpd = now;
  writeLocal();
  cloudSoon();
}
let S = loadState();
try { localStorage.setItem(STORE_KEY + ".test", "1"); localStorage.removeItem(STORE_KEY + ".test"); } catch (e) { storageOK = false; }

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
function weekStart(d){ const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function addDays(d, n){ const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function niceDate(s){
  const d = parseYmd(s), t = today(), y = ymd(addDays(new Date(), -1));
  if (s === t) return "Today"; if (s === y) return "Yesterday";
  return d.toLocaleDateString(undefined, {weekday:"short", month:"short", day:"numeric"});
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function toast(msg){ const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600); }
const prog = () => PROGRAMS[S.program];
const workouts = () => S.log.filter(e => e.kind === "workout");
const sortedLog = () => sortLogEntries(S.log);
function hasLocalData(){ return S.log.length > 0 || Object.keys(S.last).length > 0 || !!S.active; }
function confirmTwice(btn, label, fn){
  if (btn.dataset.armed){ fn(); return; }
  const orig = btn.textContent; btn.dataset.armed = "1"; btn.textContent = label; btn.classList.add("armed");
  setTimeout(() => { if (btn.isConnected){ delete btn.dataset.armed; btn.textContent = orig; btn.classList.remove("armed"); } }, 4000);
}
function navHash(hash, push){
  const target = hash ? "#" + hash.replace(/^#/, "") : location.pathname + location.search;
  if ((location.hash || "") === (hash ? "#" + hash.replace(/^#/, "") : "")) return;
  try {
    if (push) history.pushState(null, "", target);
    else history.replaceState(null, "", target);
  } catch (e) {}
}

// ---------- sound & screen wake lock ----------
let audioCtx = null;
function playTone(freq, dur, delay, gainVal){
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t0 = audioCtx.currentTime + (delay || 0);
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = "sine"; osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainVal || 0.14, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  } catch (e) {}
}
function chimeDone(){ playTone(587.33, 0.18, 0, 0.14); playTone(880, 0.28, 0.16, 0.16); }
function chimeTick(){ playTone(440, 0.08, 0, 0.08); }

let wakeLock = null;
async function keepAwake(on){
  if (!("wakeLock" in navigator)) return;
  if (!on){ if (wakeLock){ try { await wakeLock.release(); } catch (e) {} wakeLock = null; } return; }
  if (wakeLock || document.hidden) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => { wakeLock = null; });
  } catch (e) {}
}

// ---------- built-in rest & hold timer ----------
const timer = {
  state: "idle",  // idle | ready | running | done
  mode: "rest",   // rest | hold
  label: "",
  total: 0,
  rem: 0,
  readyRem: 0,
  endAt: 0,
  iv: 0,
  suggested: 0
};
function fmtSec(sec){
  const s = Math.max(0, Math.ceil(sec));
  return Math.floor(s / 60) + ":" + pad(s % 60);
}
function stopTimer(reset){
  clearInterval(timer.iv); timer.iv = 0;
  if (reset){ timer.state = "idle"; timer.rem = 0; timer.readyRem = 0; }
  renderTimer();
}
function startTimer(secs, mode, label, withLeadIn){
  clearInterval(timer.iv); timer.iv = 0;
  timer.mode = mode || "rest";
  timer.label = label || (timer.mode === "hold" ? "Hold" : "Rest");
  timer.total = secs;
  timer.rem = secs;
  if (withLeadIn){
    timer.state = "ready";
    timer.readyRem = 3;
    timer.endAt = Date.now() + 3000;
    chimeTick();
  } else {
    timer.state = "running";
    timer.endAt = Date.now() + secs * 1000;
  }
  renderTimer();
  timer.iv = setInterval(tickTimer, 200);
}
function tickTimer(){
  const left = (timer.endAt - Date.now()) / 1000;
  if (timer.state === "ready"){
    const nextSec = Math.ceil(left);
    if (nextSec !== timer.readyRem && nextSec > 0) chimeTick();
    timer.readyRem = Math.max(0, nextSec);
    if (left <= 0){
      timer.state = "running";
      timer.endAt = Date.now() + timer.total * 1000;
      timer.rem = timer.total;
      playTone(660, 0.15, 0, 0.14);
    }
    renderTimer();
    return;
  }
  if (timer.state === "running"){
    timer.rem = Math.max(0, left);
    if (left <= 0){
      clearInterval(timer.iv); timer.iv = 0;
      timer.state = "done"; timer.rem = 0;
      chimeDone();
    }
    renderTimer();
  }
}
function renderTimer(){
  const el = $("timerbar");
  if (!el) return;
  if (view !== "player" || day === null || idx >= curDay().steps.length){ el.hidden = true; return; }
  const s = curDay().steps[idx];
  el.hidden = false;
  if (timer.state === "ready"){
    const pct = Math.max(0, Math.min(100, (timer.readyRem / 3) * 100));
    el.className = "timerbar running";
    el.innerHTML = `<i class="tm-prog" style="width:${pct.toFixed(1)}%"></i>` +
      `<div class="tm-left"><span class="tm-clock">0:0${timer.readyRem}</span><span class="tm-lbl">Get ready for ${esc(timer.label)}…</span></div>` +
      `<div class="tm-btns"><button class="tm-btn" id="tm-stop">Cancel</button></div>`;
    $("tm-stop").onclick = () => stopTimer(true);
    return;
  }
  if (timer.state === "running"){
    const pct = timer.total ? Math.max(0, Math.min(100, (timer.rem / timer.total) * 100)) : 0;
    el.className = "timerbar running";
    el.innerHTML = `<i class="tm-prog" style="width:${pct.toFixed(1)}%"></i>` +
      `<div class="tm-left"><span class="tm-clock">${fmtSec(timer.rem)}</span><span class="tm-lbl">${esc(timer.label)}</span></div>` +
      `<div class="tm-btns"><button class="tm-btn" id="tm-plus">+15s</button><button class="tm-btn" id="tm-stop">Stop</button></div>`;
    $("tm-plus").onclick = () => { timer.endAt += 15000; timer.total += 15; timer.rem += 15; renderTimer(); };
    $("tm-stop").onclick = () => stopTimer(true);
    return;
  }
  if (timer.state === "done"){
    el.className = "timerbar done";
    el.innerHTML = `<i class="tm-prog" style="width:100%"></i>` +
      `<div class="tm-left"><span class="tm-clock">0:00</span><span class="tm-lbl">${esc(timer.label)} done ✓</span></div>` +
      `<div class="tm-btns"><button class="tm-btn go" id="tm-again">Again (${timer.total}s)</button><button class="tm-btn" id="tm-stop">Dismiss</button></div>`;
    $("tm-again").onclick = () => startTimer(timer.total, timer.mode, timer.label, timer.mode === "hold");
    $("tm-stop").onclick = () => stopTimer(true);
    return;
  }
  // idle
  el.className = "timerbar";
  const rec = recommendedRestSeconds(s);
  const presets = s.warm ? [60, 120, 300] : Array.from(new Set([rec, 30, 60, 90])).sort((a, b) => a - b);
  const hint = timer.suggested ? `Set done — rest ${timer.suggested}s?` : (s.warm ? "Warm-up timer" : "Rest timer");
  el.innerHTML = `<div class="tm-left"><span class="tm-lbl">⏱ ${esc(hint)}</span></div>` +
    `<div class="tm-btns">` + presets.map(sec => {
      const lbl = sec >= 60 && sec % 60 === 0 ? (sec / 60) + " min" : sec + "s";
      const hot = timer.suggested ? sec === timer.suggested : (!s.warm && sec === rec);
      return `<button class="tm-btn${hot ? " go" : ""}" data-sec="${sec}">${lbl}</button>`;
    }).join("") + `</div>`;
  el.querySelectorAll("[data-sec]").forEach(b => b.onclick = () => {
    const sec = +b.dataset.sec;
    timer.suggested = 0;
    startTimer(sec, "rest", s.warm ? "Warm-up" : "Rest", false);
  });
}

// ---------- player state ----------
let day = null, dayProg = null, idx = 0, animCtl = null, view = "home", weightSaveT = 0;
const WIDE = window.matchMedia ? matchMedia("(min-width: 900px)") : {matches: false};
const A = () => S.active;
const curDay = () => PROGRAMS[dayProg].days[day];

function flushWeightSave(){
  if (weightSaveT){ clearTimeout(weightSaveT); weightSaveT = 0; save("active"); }
}

function startDay(i, pk, push){
  pk = pk || S.program;
  const a = A();
  if (a && a.prog === pk && a.day === i) idx = Math.max(0, Math.min(a.idx || 0, PROGRAMS[pk].days[i].steps.length));
  else { S.active = {prog:pk, day:i, idx:0, sets:{}, weights:{}, editedWeights:{}, warm:{}, started:Date.now()}; idx = 0; save("active"); }
  dayProg = pk; day = i;
  timer.suggested = 0;
  show(push !== false);
}
function setView(v){
  const prev = view;
  view = v;
  $("home").hidden = v !== "home"; $("history").hidden = v !== "history"; $("player").hidden = v !== "player";
  if (v !== "player"){
    flushWeightSave();
    if (animCtl){ animCtl.destroy(); animCtl = null; }
    if (prev === "player") stopTimer(true);
    keepAwake(false);
  } else {
    keepAwake(true);
  }
  window.scrollTo(0, 0);
}
function home(fromPop){
  day = null; dayProg = null;
  if (!fromPop) navHash("", false);
  renderHome();
  setView("home");
}

// ---------- home ----------
function nextUpDay(){
  const p = S.program, last = sortedLog().find(e => e.kind === "workout" && e.prog === p && e.day != null);
  return last ? (last.day + 1) % PROGRAMS[p].days.length : 0;
}
function weekCount(start){
  const a = ymd(start), b = ymd(addDays(start, 6));
  return workouts().filter(e => e.date >= a && e.date <= b).length;
}
function streakWeeks(){
  const target = prog().days.length; let w = weekStart(new Date()), n = 0;
  if (weekCount(w) >= target) n++;
  for (let k = 0; k < 520; k++){ w = addDays(w, -7); if (weekCount(w) >= target) n++; else break; }
  return n;
}
function renderHome(){
  const P = prog(), n = P.days.length;
  document.title = "My " + P.name + " Strength Plan";
  $("title").textContent = "My " + P.name + " Strength Plan";
  $("subtitle").textContent = (n === 3 ? "Full-body workouts" : "Upper / lower split") + " for back, arms and legs. No bench or table needed, and a mat-sized space is enough. Pick today's workout (" + P.schedule + ").";
  document.querySelectorAll("#progseg button").forEach(b => b.classList.toggle("on", b.dataset.prog === S.program));
  $("nostore").hidden = storageOK;
  renderCloud();

  // resume banner
  const a = A(), r = $("resume");
  if (a){
    const ap = PROGRAMS[a.prog], d = ap.days[a.day], tot = d.steps.length - 1, at = Math.min(a.idx, tot);
    const done = Object.values(a.sets || {}).filter(Boolean).length;
    const what = ap.special ? esc(d.title) + " (special day)" : esc(ap.name) + " " + esc(d.key) + ", " + esc(d.title);
    r.innerHTML = `<div><b>Workout in progress:</b> ${what} &middot; ${at === 0 ? "warm-up" : "exercise " + Math.min(at, tot) + " of " + tot} &middot; ${done} set${done === 1 ? "" : "s"} ticked</div>` +
      `<div class="rbtns"><button class="btn primary" id="r-go">Continue</button><button class="btn ghost" id="r-drop">Discard</button></div>`;
    r.hidden = false;
    $("r-go").onclick = () => { if (!ap.special && S.program !== a.prog){ S.program = a.prog; save("program"); } startDay(a.day, a.prog, true); };
    $("r-drop").onclick = function(){ confirmTwice(this, "Tap again to discard", () => { S.active = null; save("active"); renderHome(); }); };
  } else r.hidden = true;

  // stats
  const ws = weekStart(new Date()), wc = weekCount(ws), streak = streakWeeks(), total = workouts().length;
  let dots = "";
  ["M","T","W","T","F","S","S"].forEach((l, i) => {
    const ds = ymd(addDays(ws, i)), es = S.log.filter(e => e.date === ds);
    const cls = es.some(e => e.kind === "workout") ? "w" : es.length ? "o" : "";
    dots += `<span class="wd ${cls}${ds === today() ? " today" : ""}" title="${ds}"><i></i>${l}</span>`;
  });
  $("stats").innerHTML =
    `<div class="stat"><div class="sv">${wc}<small> / ${n}</small></div><div class="sl">workouts this week</div><div class="week">${dots}</div></div>` +
    `<div class="stat"><div class="sv">${streak}</div><div class="sl">week streak <span class="hint">(weeks with ${n}+ workouts)</span></div></div>` +
    `<div class="stat"><div class="sv">${total}</div><div class="sl">workouts logged</div></div>`;

  // day cards
  const nu = nextUpDay(), daysEl = $("days");
  daysEl.className = "days n" + n; daysEl.innerHTML = "";
  P.days.forEach((d, i) => {
    const last = sortedLog().find(e => e.kind === "workout" && e.prog === S.program && e.day === i);
    const inProg = !!(a && a.prog === S.program && a.day === i);
    const isNext = i === nu && !(a && a.prog === S.program);
    let badge = "";
    if (inProg) badge = `<span class="badge prog">In progress</span>`;
    else if (i === nu) badge = `<span class="badge next">Next up</span>`;
    const cta = inProg ? "Continue →" : (isNext ? "Start workout →" : "Start →");
    const b = document.createElement("button");
    b.className = "day" + (isNext ? " isnext" : "");
    b.innerHTML = `<div class="k">${d.key}${badge}</div><div class="t">${d.title}</div><div class="m">${d.sub} &middot; ${d.steps.length - 1} exercises</div>` +
      `<div class="dayfoot"><span class="lastdone">${last ? "Last: " + niceDate(last.date) : "Not done yet"}</span><span class="daycta">${cta}</span></div>`;
    b.onclick = () => startDay(i, S.program, true);
    daysEl.appendChild(b);
  });

  // special day cards
  const spEl = $("specials"); spEl.innerHTML = "";
  PROGRAMS[SPECIAL].days.forEach((d, i) => {
    const last = sortedLog().find(e => e.kind === "workout" && e.prog === SPECIAL && e.day === i);
    const inProg = !!(a && a.prog === SPECIAL && a.day === i);
    const badge = inProg ? `<span class="badge prog">In progress</span>` : "";
    const b = document.createElement("button");
    b.className = "day sp";
    b.innerHTML = `<div class="k">Special day &middot; ${d.key}${badge}</div><div class="t">${d.title}</div><div class="m">${d.sub} &middot; ${d.steps.length - 1} exercises</div>` +
      `<div class="dayfoot"><span class="lastdone">${last ? "Last: " + niceDate(last.date) : "Not done yet"}</span><span class="daycta">${inProg ? "Continue →" : "Start →"}</span></div>`;
    b.onclick = () => startDay(i, SPECIAL, true);
    spEl.appendChild(b);
  });
}
document.querySelectorAll("#progseg button").forEach(b => b.onclick = () => {
  if (S.program === b.dataset.prog) return;
  S.program = b.dataset.prog; save("program"); renderHome();
  toast("Switched to the " + prog().name + " plan. Your history is kept.");
});

// ---------- history ----------
let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let ciFeel = "good", editingId = null, selectedCalDate = null, logLimit = 30;

function openHistory(focusCheckin, fromPop){
  editingId = null;
  fillCheckinForm(); renderHistory(); renderCloud(); setView("history");
  if (!fromPop) navHash("history", true);
  if (focusCheckin) setTimeout(() => $("checkin").scrollIntoView({behavior:"smooth", block:"start"}), 30);
}
function populateWhatOptions(sel, selectedVal, extraEntry){
  sel.innerHTML = "";
  const nu = nextUpDay();
  const group = label => { const g = document.createElement("optgroup"); g.label = label; sel.appendChild(g); return g; };
  const opt = (g, v, t, on) => { const o = document.createElement("option"); o.value = v; o.textContent = t; if (on) o.selected = true; g.appendChild(o); };
  const gp = group(prog().name + " plan");
  prog().days.forEach((d, i) => opt(gp, "d" + i, d.key + ": " + d.title, selectedVal ? selectedVal === "d" + i : i === nu));
  // If editing a workout from the other plan (3-day vs 4-day), keep its option selectable
  if (extraEntry && extraEntry.kind === "workout" && extraEntry.prog !== S.program && extraEntry.prog !== SPECIAL && PROGRAMS[extraEntry.prog]){
    const op = group(PROGRAMS[extraEntry.prog].name + " plan");
    const d = PROGRAMS[extraEntry.prog].days[extraEntry.day];
    if (d) opt(op, "p" + extraEntry.prog + "-" + extraEntry.day, d.key + ": " + d.title, true);
  }
  const gs = group("Special days");
  PROGRAMS[SPECIAL].days.forEach((d, i) => opt(gs, "s" + i, d.title, selectedVal === "s" + i));
  opt(group("Something else"), "other", "Other activity (walk, class, sport)", selectedVal === "other");
}
function fillCheckinForm(dateStr, editEntry){
  editingId = editEntry ? editEntry.id : null;
  $("ci-head").textContent = editEntry ? "Edit check-in" : "Check in";
  $("ci-sub").textContent = editEntry ? "Update the date, feel or note for this entry." : "Did a workout without the app, or went for a walk? Log it here.";
  $("ci-save").textContent = editEntry ? "Update check-in" : "Save check-in";
  $("ci-cancel").hidden = !editEntry;
  $("ci-date").value = (editEntry ? editEntry.date : dateStr) || today();
  $("ci-date").max = today();
  let val = null;
  if (editEntry){
    if (editEntry.kind !== "workout") val = "other";
    else if (editEntry.prog === SPECIAL) val = "s" + editEntry.day;
    else if (editEntry.prog === S.program) val = "d" + editEntry.day;
    else val = "p" + editEntry.prog + "-" + editEntry.day;
  }
  populateWhatOptions($("ci-what"), val, editEntry);
  $("ci-note").value = editEntry ? (editEntry.note || "") : "";
  ciFeel = editEntry && editEntry.feel ? editEntry.feel : "good";
  renderFeel($("ci-feel"), () => ciFeel, v => ciFeel = v);
}
function renderFeel(el, get, set){
  el.innerHTML = FEELS.map(([k, l]) => `<button type="button" data-f="${k}" class="${get() === k ? "on" : ""}">${l}</button>`).join("");
  el.querySelectorAll("button").forEach(b => b.onclick = () => { set(b.dataset.f); renderFeel(el, get, set); });
}
function logRowHtml(e){
  const meta = [];
  if (e.done != null) meta.push(`${e.done}/${e.total} sets`);
  if (e.feel) meta.push(FEEL_TXT[e.feel] || "");
  const wts = e.weights ? Object.entries(e.weights).filter(([, v]) => v) : [];
  return `<div class="logitem ${e.kind === "workout" ? "w" : "o"}"><div class="ld">${niceDate(e.date)}</div>` +
    `<div class="lt"><b>${esc(e.title)}</b><small>${meta.map(esc).join(" &middot; ")}${e.note ? "<br>“" + esc(e.note) + "”" : ""}` +
    (wts.length ? `<br><span class="lw">${wts.map(([k, v]) => esc(k) + ": " + esc(v)).join(" · ")}</span>` : "") + `</small></div>` +
    `<div class="logacts"><button class="editbtn" data-edit="${e.id}" aria-label="Edit this check-in" title="Edit">✎</button>` +
    `<button class="del" data-id="${e.id}" aria-label="Delete this check-in" title="Delete">✕</button></div></div>`;
}
function wireLogActions(container){
  container.querySelectorAll(".editbtn").forEach(b => b.onclick = () => {
    const entry = S.log.find(e => e.id === b.dataset.edit);
    if (!entry) return;
    fillCheckinForm(entry.date, entry);
    $("checkin").scrollIntoView({behavior:"smooth", block:"start"});
  });
  container.querySelectorAll(".del").forEach(b => b.onclick = function(){
    confirmTwice(this, "Delete?", () => {
      if (editingId === b.dataset.id) fillCheckinForm();
      S.log = S.log.filter(e => e.id !== b.dataset.id);
      S.del[b.dataset.id] = Date.now();
      save(); renderHistory(); toast("Check-in deleted");
    });
  });
}
function renderCalDay(){
  const box = $("calday");
  if (!selectedCalDate){ box.hidden = true; return; }
  const es = sortedLog().filter(e => e.date === selectedCalDate);
  box.hidden = false;
  box.innerHTML = `<div class="calday-head"><b>${niceDate(selectedCalDate)} (${selectedCalDate})</b>` +
    `<button class="link" id="calday-add">+ Check in for this day</button></div>` +
    (es.length ? es.map(logRowHtml).join("") : `<p class="pair" style="margin:4px 0 0">Nothing logged on this day yet.</p>`);
  $("calday-add").onclick = () => { fillCheckinForm(selectedCalDate); $("checkin").scrollIntoView({behavior:"smooth", block:"start"}); };
  wireLogActions(box);
}
function renderHistory(){
  // calendar
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  $("cal-title").textContent = calMonth.toLocaleDateString(undefined, {month:"long", year:"numeric"});
  const first = new Date(y, m, 1), off = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
  let h = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d => `<div class="cw">${d}</div>`).join("");
  for (let i = 0; i < off; i++) h += `<div class="cd empty"></div>`;
  for (let dd = 1; dd <= dim; dd++){
    const ds = ymd(new Date(y, m, dd)), es = S.log.filter(e => e.date === ds), fut = ds > today();
    const marks = es.map(e => `<i class="cdot ${e.kind === "workout" ? "w" : "o"}"></i>`).join("");
    h += `<button class="cd${ds === today() ? " today" : ""}${es.length ? " has" : ""}${ds === selectedCalDate ? " sel" : ""}" data-d="${ds}"${fut ? " disabled" : ""} title="${es.map(e => esc(e.title)).join(", ")}"><span>${dd}</span><span class="marks">${marks}</span></button>`;
  }
  $("cal").innerHTML = h;
  $("cal").querySelectorAll(".cd[data-d]").forEach(b => b.onclick = () => {
    const ds = b.dataset.d, has = S.log.some(e => e.date === ds);
    selectedCalDate = ds;
    renderHistory();
    if (!has){ fillCheckinForm(ds); $("checkin").scrollIntoView({behavior:"smooth", block:"start"}); }
  });
  $("cal-next").disabled = y === new Date().getFullYear() && m === new Date().getMonth();
  const ms = ymd(first), me = ymd(new Date(y, m, dim));
  const inMonth = S.log.filter(e => e.date >= ms && e.date <= me);
  const nw = inMonth.filter(e => e.kind === "workout").length, no = inMonth.length - nw;
  $("histstats").innerHTML = `<b>${nw}</b> workout${nw === 1 ? "" : "s"} and <b>${no}</b> other activit${no === 1 ? "y" : "ies"} this month.`;
  renderCalDay();

  // list
  const L = sortedLog(), shown = L.slice(0, logLimit);
  $("loglist").innerHTML = shown.length
    ? shown.map(logRowHtml).join("") + (L.length > logLimit ? `<button class="btn ghost showmore" id="log-more">Show more (${L.length - logLimit} older)</button>` : "")
    : `<p class="pair">No check-ins yet. Finish a workout, or log one with the form.</p>`;
  wireLogActions($("loglist"));
  if ($("log-more")) $("log-more").onclick = () => { logLimit += 40; renderHistory(); };
}
$("cal-prev").onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderHistory(); };
$("cal-next").onclick = () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderHistory(); };
$("ci-cancel").onclick = () => fillCheckinForm();
$("ci-save").onclick = () => {
  const date = $("ci-date").value || today(), what = $("ci-what").value;
  if (date > today()){ toast("That date is in the future"); return; }
  const note = $("ci-note").value.trim();
  const patch = {date, feel:ciFeel, note};
  if (what === "other"){
    Object.assign(patch, {kind:"other", title:"Other activity"});
    delete patch.prog; delete patch.day;
  } else if (what[0] === "p"){
    const parts = what.slice(1).split("-"), pk = parts[0], i = +parts[1];
    Object.assign(patch, {kind:"workout", prog:pk, day:i, title:dayName(pk, i)});
  } else {
    const pk = what[0] === "s" ? SPECIAL : S.program, i = +what.slice(1);
    Object.assign(patch, {kind:"workout", prog:pk, day:i, title:dayName(pk, i)});
  }
  if (editingId){
    const existing = S.log.find(e => e.id === editingId);
    if (existing){
      Object.assign(existing, patch, {rev:Date.now()});
      if (patch.kind === "other"){ delete existing.prog; delete existing.day; }
      save();
      selectedCalDate = date;
      calMonth = new Date(parseYmd(date).getFullYear(), parseYmd(date).getMonth(), 1);
      fillCheckinForm(); renderHistory(); toast("Check-in updated ✓");
      return;
    }
  }
  const e = Object.assign({id:newId(), at:Date.now()}, patch);
  S.log.push(e); save();
  selectedCalDate = date;
  calMonth = new Date(parseYmd(date).getFullYear(), parseYmd(date).getMonth(), 1);
  renderHistory(); fillCheckinForm(); toast("Checked in ✓");
};
$("exp").onclick = () => {
  const blob = new Blob([JSON.stringify(S, null, 2)], {type:"application/json"});
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "workout-backup-" + today() + ".json";
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
};
$("imp").onclick = () => $("impfile").click();
$("impfile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !Array.isArray(d.log)) throw new Error("bad");
    const ids = new Set(S.log.map(x => x.id)), now = Date.now(); let added = 0;
    d.log.forEach(x => { if (x && x.id && x.date && x.title && !ids.has(x.id)){ S.log.push(Object.assign({}, x, {rev:now})); added++; } });
    if (d.last && typeof d.last === "object") Object.entries(d.last).forEach(([k, v]) => { if (v && v.date && (!S.last[k] || v.date > S.last[k].date)) S.last[k] = Object.assign({}, v, {at:now}); });
    save(); renderHistory(); toast("Imported " + added + " check-in" + (added === 1 ? "" : "s"));
  } catch (err) { toast("That file isn't a backup from this site"); }
};
$("wipe").onclick = function(){
  confirmTwice(this, cloud.user ? "Tap again: deletes here and in the cloud" : "Tap again to delete everything", () => {
    const now = Date.now(), del = Object.assign({}, S.del), p = S.program;
    S.log.forEach(e => del[e.id] = now);
    S = blankState(); S.program = p; S.del = del; S.wipedAt = now;
    selectedCalDate = null; editingId = null;
    save("all"); renderHistory(); toast("All data cleared");
  });
};
$("open-history").onclick = () => openHistory(false);
$("open-checkin").onclick = () => openHistory(true);
$("hist-home").onclick = () => home(false);

// ---------- cloud sync (Firebase) ----------
const FB_CFG = {
  apiKey: "AIzaSyCEg5XQJS3mD_FSomUo4ut_cNC3lnWtNIQ",
  authDomain: "workout-plan-3a087.firebaseapp.com",
  projectId: "workout-plan-3a087",
  storageBucket: "workout-plan-3a087.firebasestorage.app",
  messagingSenderId: "3893794155",
  appId: "1:3893794155:web:930e0148855f2b57f1e82e"
};
const FB_SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
const USER_DOMAIN = "@workout-plan-3a087.firebaseapp.com";
const LIVE_URL = "https://workout-plan-3a087.web.app";
const canCloud = /^https?:$/.test(location.protocol);
const cloud = {user:null, state:"off", at:0, msg:"", conflict:null, open:false};
let fbP = null, fb = null, pushT = null, syncP = null, syncAgain = false;

function getStoredUid(){ try { return localStorage.getItem(UID_KEY) || ""; } catch (e) { return ""; } }
function getStoredUname(){ try { return localStorage.getItem(UID_NAME_KEY) || ""; } catch (e) { return ""; } }
function setStoredUid(u){
  try {
    localStorage.setItem(UID_KEY, u.uid);
    localStorage.setItem(UID_NAME_KEY, (u.email || "").split("@")[0]);
  } catch (e) {}
}

function loadFb(){
  if (!fbP) fbP = (async () => {
    const [app, A, F] = await Promise.all(["firebase-app", "firebase-auth", "firebase-firestore"].map(n => import(FB_SDK + n + ".js")));
    const inst = app.initializeApp(FB_CFG);
    fb = {A, F, auth:A.getAuth(inst), db:F.getFirestore(inst)};
    A.onAuthStateChanged(fb.auth, u => {
      cloud.user = u;
      if (u){
        try { localStorage.setItem(CLOUD_FLAG, "1"); } catch (e) {}
        const prevUid = getStoredUid();
        // Protect against silently merging another user's local history on a shared device
        if (prevUid && prevUid !== u.uid && hasLocalData()){
          cloud.conflict = {prevName: getStoredUname() || "another account"};
          setCloud("conflict");
          return;
        }
        cloud.conflict = null;
        setStoredUid(u);
        syncNow();
      } else {
        cloud.conflict = null;
        cloud.state = "off";
        renderCloud();
      }
    });
    return fb;
  })().catch(e => { fbP = null; throw e; });
  return fbP;
}
function setCloud(state, msg){ cloud.state = state; cloud.msg = msg || ""; renderCloud(); }
function cloudSoon(){
  if (!cloud.user || cloud.conflict) return;
  clearTimeout(pushT); pushT = setTimeout(() => { pushT = null; syncNow(); }, 1500);
}
async function resolveAccountConflict(mergeLocal){
  if (!cloud.user) return;
  if (!mergeLocal){ S = blankState(); writeLocal(); }
  cloud.conflict = null;
  setStoredUid(cloud.user);
  await syncNow();
  if (view === "home") renderHome();
  else if (view === "history") renderHistory();
  toast(mergeLocal ? "Merged local history into your account" : "Loaded your cloud account");
}
async function syncNow(){
  if (!cloud.user || !fb || cloud.conflict) return;
  if (syncP){ syncAgain = true; return syncP; }
  clearTimeout(pushT); pushT = null;
  syncP = (async () => {
    setCloud("syncing");
    try {
      const {F, db} = fb, ref = F.doc(db, "users", cloud.user.uid);
      const snap = await F.getDoc(ref);
      let remote = null;
      if (snap.exists()){ try { remote = normState(JSON.parse(snap.data().state), PROGRAMS); } catch (e) {} }
      const merged = remote ? mergeStates(S, remote) : mergeStates(S, blankState());
      if (JSON.stringify(merged.active) === JSON.stringify(S.active)) merged.active = S.active;
      const mj = JSON.stringify(merged), changedHere = mj !== JSON.stringify(S);
      S = merged; writeLocal();
      if (!remote || mj !== JSON.stringify(remote)) await F.setDoc(ref, {state:mj, updatedAt:F.serverTimestamp()});
      cloud.at = Date.now(); setCloud("ok");
      if (changedHere){
        if (view === "home") renderHome();
        else if (view === "history") renderHistory();
        else if (view === "player" && day !== null){
          if (!S.active) home(false);
          else show(false, true);
        }
      }
    } catch (e) {
      const off = navigator.onLine === false || /offline|unavailable|network/i.test((e.code || "") + " " + (e.message || ""));
      setCloud(off ? "offline" : "error", e.code || e.message);
    }
  })();
  try { await syncP; } finally { syncP = null; if (syncAgain){ syncAgain = false; syncNow(); } }
}
const AUTH_ERR = {
  "auth/invalid-credential":"Wrong username or password.", "auth/wrong-password":"Wrong username or password.",
  "auth/user-not-found":"Wrong username or password.", "auth/invalid-login-credentials":"Wrong username or password.",
  "auth/email-already-in-use":"That username is taken. If it's yours, use Sign in.",
  "auth/weak-password":"Password needs at least 6 characters.",
  "auth/too-many-requests":"Too many tries. Wait a few minutes and try again.",
  "auth/network-request-failed":"No connection. Try again when you're online.",
  "auth/operation-not-allowed":"New accounts are turned off for this site.", "auth/admin-restricted-operation":"New accounts are turned off for this site."
};
async function doAuth(p, create){
  const u = $(p + "-user").value.trim(), pw = $(p + "-pass").value, msg = $(p + "-msg");
  if (!/^[A-Za-z0-9._-]{3,30}$/.test(u)){ msg.textContent = "Username: 3 to 30 letters, numbers, dots, dashes or underscores."; return; }
  if (pw.length < 6){ msg.textContent = "Password needs at least 6 characters."; return; }
  msg.textContent = create ? "Creating your account…" : "Signing in…";
  const btns = document.querySelectorAll(".cloudform button"); btns.forEach(b => b.disabled = true);
  try {
    const {A, auth} = await loadFb(), email = u.toLowerCase() + USER_DOMAIN;
    if (create) await A.createUserWithEmailAndPassword(auth, email, pw);
    else await A.signInWithEmailAndPassword(auth, email, pw);
    toast(create ? "Account created. Your history is syncing." : "Signed in.");
  } catch (e) {
    msg.textContent = AUTH_ERR[e.code] || (e.code ? "Couldn't sign in (" + e.code + ")." : "Couldn't reach the sync service. Check your connection.");
    btns.forEach(b => b.disabled = false);
  }
}
function cloudForm(p){
  return `<form class="form cloudform" id="${p}-form" autocomplete="on">` +
    `<div class="cfrow"><label>Username <input type="text" id="${p}-user" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="30" required></label>` +
    `<label>Password <input type="password" id="${p}-pass" autocomplete="current-password" minlength="6" required></label></div>` +
    `<div class="cloudmsg" id="${p}-msg"></div>` +
    `<div class="cloudbtns"><button class="btn primary" type="submit">Sign in</button><button class="btn ghost" type="button" id="${p}-new">Create account</button></div></form>`;
}
function wireForm(p){
  $(p + "-form").onsubmit = e => { e.preventDefault(); doAuth(p, false); };
  $(p + "-new").onclick = () => doAuth(p, true);
}
function signOutBtn(btn){
  btn.onclick = function(){
    confirmTwice(this, "Tap again to sign out", async () => {
      try { localStorage.removeItem(CLOUD_FLAG); } catch (e) {}
      try { await fb.A.signOut(fb.auth); } catch (e) {}
      cloud.user = null; cloud.at = 0; cloud.conflict = null; setCloud("off");
      toast("Signed out. Your history stays on this device.");
    });
  };
}
function conflictHtml(p, prevName){
  return `<div class="conflictbox"><p><b>Different account detected:</b> this device has workouts from <b>${esc(prevName)}</b>. Load only your cloud account, or merge this device's workouts into it?</p>` +
    `<div class="cloudbtns"><button class="btn primary" id="${p}-fresh">Use my cloud account</button><button class="btn ghost" id="${p}-merge">Merge local data</button></div></div>`;
}
function renderCloud(){
  const box = $("cloudbox"), top = $("cloudtop"), name = cloud.user ? cloud.user.email.split("@")[0] : "";
  const when = cloud.at ? new Date(cloud.at).toLocaleTimeString(undefined, {hour:"numeric", minute:"2-digit"}) : "";
  const st = {syncing:"Syncing…", ok:"Synced" + (when ? " at " + when : ""), loading:"Connecting…",
    conflict:"Choose how to handle workouts saved on this device.",
    offline:"Offline. Changes are saved here and will sync when you're back online.",
    error:"Sync problem" + (cloud.msg ? " (" + cloud.msg + ")" : "") + ". Your data is safe here; try Sync now."}[cloud.state] || "";
  const bad = cloud.state === "error" || cloud.state === "offline" || cloud.state === "conflict";
  $("datanote").textContent = cloud.user
    ? "Saved in this browser and synced to your account. You can still export a backup file any time."
    : "Saved only in this browser. Sign in above to sync it, or export a backup now and then.";
  const keep = {}; ["h", "c"].forEach(p => { if ($(p + "-user")) keep[p] = [$(p + "-user").value, $(p + "-pass").value, $(p + "-msg").textContent]; });
  const restore = p => { if (keep[p]){ $(p + "-user").value = keep[p][0]; $(p + "-pass").value = keep[p][1]; $(p + "-msg").textContent = keep[p][2]; } };

  if (!canCloud){
    box.innerHTML = `<p class="pair">Cloud sync works on the online version of this page: <a href="${LIVE_URL}">${LIVE_URL.replace("https://", "")}</a>. Export a backup below and import it there to bring this history along.</p>`;
    top.hidden = true; return;
  }
  top.hidden = false;
  if (cloud.user && cloud.conflict){
    box.innerHTML = `<div class="cloudstat">Signed in as <b>${esc(name)}</b></div>` + conflictHtml("c", cloud.conflict.prevName);
    $("c-fresh").onclick = () => resolveAccountConflict(false);
    $("c-merge").onclick = () => resolveAccountConflict(true);
    top.className = "cloudtop";
    top.innerHTML = `<div class="ct"><b>☁ Signed in as ${esc(name)}</b></div>` + conflictHtml("h", cloud.conflict.prevName);
    $("h-fresh").onclick = () => resolveAccountConflict(false);
    $("h-merge").onclick = () => resolveAccountConflict(true);
    return;
  }
  if (cloud.user){
    box.innerHTML = `<div class="cloudstat">Signed in as <b>${esc(name)}</b><span class="st${bad ? " bad" : ""}">${esc(st)}</span></div>` +
      `<div class="cloudbtns"><button class="btn ghost" id="cl-sync"${cloud.state === "syncing" ? " disabled" : ""}>Sync now</button><button class="btn ghost" id="cl-out">Sign out</button></div>`;
    $("cl-sync").onclick = () => syncNow();
    signOutBtn($("cl-out"));
    top.className = "cloudtop on" + (bad ? " bad" : "");
    top.innerHTML = `<div class="cloudbar"><div class="cloudbar-l"><span class="ci">☁</span><div class="ct">Signed in as <b>${esc(name)}</b><small>${esc(cloud.state === "error" ? "Sync problem. Your data is safe here." : st)}</small></div></div>` +
      `<div style="display:flex;gap:10px;align-items:center"><button class="link" id="ct-sync"${cloud.state === "syncing" ? " disabled" : ""}>Sync</button><button class="link" id="ct-out">Sign out</button></div></div>`;
    $("ct-sync").onclick = () => syncNow();
    signOutBtn($("ct-out"));
    return;
  }
  if (cloud.state === "loading" || cloud.state === "offline"){
    const t = cloud.state === "loading" ? "Signing you in…" : "Offline. Your history is saved here and will sync when you're back online.";
    box.innerHTML = `<p class="pair">${esc(t)}</p>`;
    top.className = "cloudtop on" + (cloud.state === "offline" ? " bad" : "");
    top.innerHTML = `<div class="cloudbar"><div class="cloudbar-l"><span class="ci">☁</span><div class="ct">${esc(t)}</div></div></div>`;
    return;
  }
  box.innerHTML = `<p class="pair">Back up your history and use it on your phone and computer. Pick a username and password the first time, then sign in with them on each device.</p>` + cloudForm("c");
  wireForm("c"); restore("c");
  top.className = "cloudtop";
  if (cloud.open || (keep.h && (keep.h[0] || keep.h[2]))){
    cloud.open = true;
    top.innerHTML = `<div class="cloudbar"><div class="cloudbar-l"><span class="ci">☁</span><div class="ct"><b>Sync across devices</b><small>Sign in or create an account to back up your history.</small></div></div>` +
      `<button class="link" type="button" id="ct-toggle">Hide</button></div>` + cloudForm("h");
    wireForm("h"); restore("h");
    $("ct-toggle").onclick = () => { cloud.open = false; renderCloud(); };
  } else {
    top.innerHTML = `<div class="cloudbar"><div class="cloudbar-l"><span class="ci">☁</span><div class="ct"><b>Sync across devices</b> <span style="color:var(--muted)">&middot; optional backup for phone &amp; desktop</span></div></div>` +
      `<button class="link" type="button" id="ct-toggle">Sign in</button></div>`;
    $("ct-toggle").onclick = () => { cloud.open = true; renderCloud(); setTimeout(() => { if ($("h-user")) $("h-user").focus(); }, 20); };
  }
}
function cloudStart(){
  if (!canCloud) return;
  let had = false; try { had = localStorage.getItem(CLOUD_FLAG) === "1"; } catch (e) {}
  if (!had) return;
  setCloud(navigator.onLine === false ? "offline" : "loading");
  loadFb().catch(() => setCloud("offline"));
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible"){
    if (view === "player") keepAwake(true);
    if (cloud.user) syncNow();
  } else {
    flushWeightSave();
    if (cloud.user && pushT) syncNow();
  }
});
window.addEventListener("beforeunload", flushWeightSave);
window.addEventListener("online", () => {
  if (cloud.user) syncNow();
  else if (canCloud && !fb){ try { if (localStorage.getItem(CLOUD_FLAG) === "1") cloudStart(); } catch (e) {} }
});

// ---------- player ----------
function cueList(a){ return "<ul class='cues'>" + a.map(c => "<li>" + c + "</li>").join("") + "</ul>"; }
function stepCueList(a){ return "<ol class='stepcues'>" + a.map(c => "<li>" + c + "</li>").join("") + "</ol>"; }

function stepProgress(d, a, i){
  const s = d.steps[i];
  if (s.warm){
    const w = a.warm || {}, n = s.cues.length;
    let done = 0; for (let k = 0; k < n; k++) if (w[k]) done++;
    return {done, total: n};
  }
  let done = 0;
  for (let k = 1; k <= (s.sets || 0); k++) if (a.sets && a.sets[i + "-" + k]) done++;
  return {done, total: s.sets || 0};
}

function pillHtml(d, a, i){
  const s = d.steps[i], p = stepProgress(d, a, i);
  const cls = ["steppill"];
  if (i === idx) cls.push("cur");
  if (p.total > 0 && p.done >= p.total) cls.push("done");
  else if (p.done > 0) cls.push("part");
  const txt = s.warm ? "Warm-up" : (s.label === "Finisher" ? "Finisher" : s.label);
  const mark = p.total > 0 && p.done >= p.total ? " ✓" : (p.done > 0 && !s.warm ? ` ${p.done}/${p.total}` : "");
  return `<button type="button" class="${cls.join(" ")}" data-go="${i}" title="${esc(s.warm ? s.title : s.ex)}">${esc(txt)}${mark}</button>`;
}

function renderStepBar(){
  const el = $("stepbar"), stat = $("setstat");
  const d = curDay(), a = A();
  if (!el || !d || !a){ if (el) el.hidden = true; if (stat) stat.hidden = true; return; }
  let totalSets = 0; d.steps.forEach(s => totalSets += s.sets || 0);
  const doneSets = Object.values(a.sets || {}).filter(Boolean).length;
  if (stat){
    stat.hidden = idx >= d.steps.length;
    stat.textContent = `${doneSets} / ${totalSets} sets`;
  }
  el.hidden = idx >= d.steps.length;
  if (el.hidden) return;
  let html = "";
  for (let i = 0; i < d.steps.length; i++){
    const s = d.steps[i], nxt = d.steps[i + 1];
    if (s.with && nxt && nxt.label === s.with){
      html += `<span class="stepgrp">${pillHtml(d, a, i)}${pillHtml(d, a, i + 1)}</span>`;
      i++;
    } else {
      html += pillHtml(d, a, i);
    }
  }
  el.innerHTML = html;
  el.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { idx = +b.dataset.go; timer.suggested = 0; show(false); });
}

function renderDone(){
  const a = A(), d = curDay();
  let total = 0; d.steps.forEach(s => total += s.sets || 0);
  const done = Object.values(a.sets || {}).filter(Boolean).length;
  a.feel = a.feel || "good";
  const performedWeights = collectPerformedWeights(a, d.steps);
  const wtEntries = Object.entries(performedWeights);
  $("done").innerHTML =
    `<h2>Workout done 🎉</h2><p class="sub">Nice work. Do a gentle stretch and drink some water.</p>` +
    `<div class="donesum"><b>${done}</b> of <b>${total}</b> sets ticked` +
    (wtEntries.length ? `<br><small style="color:var(--muted)">Weights to save: ${wtEntries.map(([k, v]) => esc(k) + " (" + esc(v) + ")").join(", ")}</small>` : "") +
    `</div>` +
    `<div class="form">` +
    `<label>How did it feel? <span class="feel" id="dn-feel"></span></label>` +
    `<label>Date <input type="date" id="dn-date"></label>` +
    `<label>Note (optional) <input type="text" id="dn-note" maxlength="140" placeholder="e.g. went up to 12 lb on rows"></label>` +
    `<button class="btn primary" id="dn-save">Save check-in</button>` +
    `<button class="link" id="dn-skip">Finish without logging</button></div>`;
  $("dn-date").value = today(); $("dn-date").max = today();
  renderFeel($("dn-feel"), () => a.feel, v => { a.feel = v; save("active"); });
  $("dn-save").onclick = () => {
    flushWeightSave();
    const date = $("dn-date").value && $("dn-date").value <= today() ? $("dn-date").value : today();
    const weights = collectPerformedWeights(a, d.steps), now = Date.now();
    Object.entries(weights).forEach(([k, v]) => { S.last[k] = {w:v, date, at:now}; });
    S.log.push({id:newId(), kind:"workout", date, at:now, prog:dayProg, day, title:dayName(dayProg, day),
                done, total, feel:a.feel, note:$("dn-note").value.trim(), weights});
    S.active = null; save("active"); home(false); toast("Checked in ✓ Nice work!");
  };
  $("dn-skip").onclick = function(){ confirmTwice(this, "Tap again: this workout won't be logged", () => { S.active = null; save("active"); home(false); }); };
}

function updateAnimUi(){
  const badge = $("animbadge"), hint = $("animhint");
  if (!animCtl) return;
  const playing = animCtl.isPlaying();
  if (badge) badge.hidden = playing;
  if (hint) hint.textContent = playing ? "Tap to pause" : "Paused · tap to play";
}

function show(pushHistory, silent){
  flushWeightSave();
  const d = curDay(), total = d.steps.length, a = A();
  setView("player");
  $("day-name").textContent = dayName(dayProg, day);
  navHash("p" + dayProg + "-d" + (day + 1) + "-" + (idx + 1), !!pushHistory);
  if (!silent){ a.idx = idx; save("active"); }
  const finished = idx >= total;
  $("card").hidden = finished; $("done").hidden = !finished;
  $("nav").hidden = finished; $("rest").hidden = finished; $("topnav").style.visibility = finished ? "hidden" : "";
  $("bar").style.width = (Math.min(idx, total) / total * 100) + "%";
  renderStepBar();
  renderTimer();
  if (finished){
    if (animCtl){ animCtl.destroy(); animCtl = null; }
    stopTimer(true);
    $("count").textContent = "Everything complete";
    renderDone();
    window.scrollTo(0, 0);
    return;
  }

  const s = d.steps[idx];
  $("count").textContent = idx === 0 ? "Warm-up, then " + (total - 1) + " exercises" : `Exercise ${idx} of ${total - 1}`;
  let h = "", wk = null;
  if (s.warm){
    const wState = a.warm || {};
    const list = "<ul class='cues warmcheck'>" + s.cues.map((c, ci) => {
      const ck = !!wState[ci];
      return `<li><label class="${ck ? "checked" : ""}"><input type="checkbox" data-wi="${ci}"${ck ? " checked" : ""}><span>${c}</span></label></li>`;
    }).join("") + "</ul>";
    h = `<h2>${s.title}</h2><p class="pair">Loosen up before the heavy stuff. Keep it easy.</p>` + list;
    if (d.about) h += `<div class="about"><h3>About this day</h3>${cueList(d.about)}</div>`;
    $("card").className = "card warmcard";
  } else {
    const ex = EX[s.ex], imgs = IMG[ex.img] || [], cap = ex.cap || ["Start","Finish"];
    const hasAnim = FIG.keys.includes(s.ex), rest = s.rest || ["30 sec", "60–90 sec"];
    const pairIdx = pairedStepIndex(d.steps, idx);
    const pairEx = pairIdx >= 0 ? d.steps[pairIdx] : null;
    wk = s.wkey || s.ex;
    let head = `<div class="titlerow"><span class="label">${s.label}</span><h2>${s.ex}</h2></div>`;
    if (pairEx){
      const arrow = pairIdx > idx ? `Switch to ${pairEx.label} →` : `← Switch to ${pairEx.label}`;
      head += `<div class="pair"><span>Paired with ${s.with}: do this, rest ${rest[0]}, do ${s.with}, then rest ${rest[1]}.</span>` +
        `<button type="button" class="pairbtn" id="pair-jump" title="${esc(pairEx.ex)}">${arrow}</button></div>`;
    } else {
      head += `<div class="pair"><span>${s.how || "Do this after your pairs are finished."}</span></div>`;
    }
    head += `<div class="chips"><span class="chip dose">${s.dose}</span>` + (s.bone ? `<span class="chip bone">🦴 ${s.bone}</span>` : "") + ex.focus.map(f => `<span class="chip">${f}</span>`).join("") + `</div>`;
    if (s.tip) head += `<div class="daytip">${s.tip}</div>`;
    let media = imgs.length ? `<div class="tabs">` + (hasAnim ? `<button type="button" class="tab on" data-tab="anim">Animation</button>` : ``) + `<button type="button" class="tab${hasAnim ? "" : " on"}" data-tab="photo">Real photos</button></div>` : `<div class="tabs"><button type="button" class="tab on" data-tab="anim">Animation</button><span class="nophoto">No real photos for this one. See the video below.</span></div>`;
    if (hasAnim) media += `<div class="pane" id="pane-anim"><div class="animwrap"><button type="button" class="anim" id="anim" aria-label="Pause or play ${esc(s.ex)} animation"></button><span class="animbadge" id="animbadge" hidden>⏸ Paused</span></div><div class="legend"><span><i class="dot"></i>Red glow = where you should feel it</span><span id="animhint">Tap to pause</span></div></div>`;
    media += `<div class="pane" id="pane-photo"${hasAnim ? " hidden" : ""}>`;
    if (imgs.length) media += `<div class="photos">` + imgs.map((u, i) => `<figure><img src="${u}" alt="${esc(s.ex)}, ${esc(cap[i])}"><figcaption>${esc(cap[i])}</figcaption></figure>`).join("") + `</div>`;
    if (ex.photo) media += `<div class="photonote">📷 ${ex.photo}</div>`;
    media += `</div>`;
    let info = `<h3>How to do it</h3>` + stepCueList(ex.cues);
    info += `<div class="tips"><div class="easier"><b>💡 Too hard right now?</b> ${ex.easier}</div>`;
    if (ex.board) info += `<div class="board"><b>🪵 Platform option:</b> ${ex.board}</div>`;
    info += `</div>`;
    const timed = parseTimedDose(s.dose);
    if (timed){
      const mid = Math.round((timed.min + timed.max) / 2);
      const opts = Array.from(new Set([timed.min, mid, timed.max])).sort((x, y) => x - y);
      info += `<div class="holdbox"><b>Hold timer${timed.perSide ? " (per side)" : ""}:</b>` +
        opts.map(sec => `<button type="button" class="tm-btn" data-hold="${sec}">${sec}s</button>`).join("") +
        `<span style="color:var(--muted);font-size:12px">3s get-ready lead-in</span></div>`;
    }
    info += `<div class="setrow"><h3>Sets done</h3><div class="sets">`;
    for (let i = 1; i <= s.sets; i++){ const k = idx + "-" + i, on = !!(a.sets && a.sets[k]); info += `<button type="button" data-k="${k}" class="${on ? "on" : ""}">${on ? "✓ " : ""}Set ${i}</button>`; }
    info += `</div></div>`;
    const last = S.last[wk], cur = a.weights && a.weights[wk] != null ? a.weights[wk] : (last ? last.w : "");
    info += `<div class="wrow"><label for="wlog">Used</label><input id="wlog" type="text" maxlength="40" value="${esc(cur)}" placeholder="e.g. 10 lb, green band, on knees">` +
      `<small>${last ? "Last time: <b>" + esc(last.w) + "</b> (" + niceDate(last.date) + ")" : "Saved when you tick a set"}</small></div>`;
    const hist = exerciseWeightHistory(S.log, wk, 6);
    if (hist.length > 1){
      info += `<details class="whist"><summary>Weight history (${hist.length})</summary><ul>` +
        hist.map(x => `<li><b>${esc(x.w)}</b> <span>· ${niceDate(x.date)}</span></li>`).join("") + `</ul></details>`;
    }
    const video = ex.vid
      ? `<div class="vrow"><a class="vcard" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=${ex.vid}"><span class="vthumb"><img loading="lazy" src="https://i.ytimg.com/vi/${ex.vid}/hqdefault.jpg" alt="" onerror="this.parentNode.style.display='none'"><span class="play">▶</span></span><span class="vtxt"><b>Watch a tutorial video</b><small>Opens YouTube</small></span></a>` +
        `<a class="more" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(ex.vq)}">More videos for this exercise</a></div>`
      : `<div class="vrow"><a class="vcard" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(ex.vq)}"><span class="vthumb"><span class="play">▶</span></span><span class="vtxt"><b>Watch tutorial videos</b><small>Searches YouTube for form guides</small></span></a></div>`;
    h = WIDE.matches ? `<div class="colL">${media}${video}</div><div class="colR">${head}${info}</div>` : head + media + info + video;
    $("card").className = "card split";
    if (!a.weights) a.weights = {};
    if (a.weights[wk] == null && last) a.weights[wk] = last.w;
  }

  if (animCtl){ animCtl.destroy(); animCtl = null; }
  $("card").innerHTML = h;

  // wire warm-up checkboxes
  $("card").querySelectorAll("input[data-wi]").forEach(cb => cb.onchange = () => {
    if (!a.warm) a.warm = {};
    a.warm[cb.dataset.wi] = cb.checked;
    cb.parentElement.classList.toggle("checked", cb.checked);
    save("active");
    renderStepBar();
  });

  // wire animation
  const animEl = $("anim");
  if (animEl){
    const reduced = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
    animCtl = FIG.mount(animEl, d.steps[idx].ex, {paused: reduced});
    updateAnimUi();
    animEl.onclick = () => { animCtl.toggle(); updateAnimUi(); };
  }

  // wire tabs (pauses animation rAF while viewing real photos)
  $("card").querySelectorAll(".tab").forEach(b => b.onclick = () => {
    $("card").querySelectorAll(".tab").forEach(x => x.classList.toggle("on", x === b));
    const isAnim = b.dataset.tab === "anim";
    const pa = $("pane-anim"), pp = $("pane-photo");
    if (pa) pa.hidden = !isAnim;
    if (pp) pp.hidden = isAnim;
    if (animCtl) animCtl.setVisible(isAnim);
  });

  // wire pair quick-jump
  if ($("pair-jump")) $("pair-jump").onclick = () => {
    const pi = pairedStepIndex(d.steps, idx);
    if (pi >= 0){ idx = pi; show(false); }
  };

  // wire hold timers
  $("card").querySelectorAll("[data-hold]").forEach(b => b.onclick = () => {
    startTimer(+b.dataset.hold, "hold", s.ex + " hold", true);
  });

  // wire set toggles
  $("card").querySelectorAll(".sets button").forEach(b => b.onclick = () => {
    if (!a.sets) a.sets = {};
    const k = b.dataset.k; a.sets[k] = !a.sets[k]; save("active");
    const n = b.textContent.replace("✓ ", "");
    b.className = a.sets[k] ? "on" : ""; b.textContent = (a.sets[k] ? "✓ " : "") + n;
    renderStepBar();
    if (a.sets[k] && timer.state === "idle"){
      timer.suggested = recommendedRestSeconds(s);
      renderTimer();
    }
  });

  // wire weight input
  const wl = $("wlog");
  if (wl){
    wl.oninput = () => {
      if (!a.weights) a.weights = {};
      if (!a.editedWeights) a.editedWeights = {};
      a.weights[wk] = wl.value;
      a.editedWeights[wk] = true;
      clearTimeout(weightSaveT);
      weightSaveT = setTimeout(() => { weightSaveT = 0; save("active"); }, 300);
    };
    wl.onblur = flushWeightSave;
  }

  $("prev").disabled = $("prevT").disabled = idx === 0;
  $("next").textContent = $("nextT").textContent = idx === total - 1 ? "Finish" : "Next";
  window.scrollTo(0, 0);
}

const go = n => { const t = curDay().steps.length; idx = Math.max(0, Math.min(t, idx + n)); timer.suggested = 0; show(false); };
$("next").onclick = $("nextT").onclick = () => go(1);
$("prev").onclick = $("prevT").onclick = () => go(-1);
if (WIDE.addEventListener) WIDE.addEventListener("change", () => { if (view === "player" && day !== null) show(false, true); });
$("back-home").onclick = () => home(false);

document.addEventListener("keydown", e => {
  if (view !== "player" || !document.activeElement || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.key === "ArrowRight" && idx < curDay().steps.length) go(1);
  else if (e.key === "ArrowLeft" && idx > 0) go(-1);
  else if (e.key === " " && animCtl && document.activeElement.tagName !== "BUTTON"){
    e.preventDefault(); animCtl.toggle(); updateAnimUi();
  } else if ((e.key === "p" || e.key === "P") && day !== null){
    const pi = pairedStepIndex(curDay().steps, idx);
    if (pi >= 0){ idx = pi; show(false); }
  } else if (/^[1-9]$/.test(e.key) && day !== null){
    const btn = $("card").querySelector(`.sets button[data-k="${idx}-${e.key}"]`);
    if (btn) btn.click();
  }
});

// ---------- theme toggle ----------
const THEME_KEY = STORE_KEY + ".theme";
function isDarkNow(){
  const t = document.documentElement.getAttribute("data-theme");
  if (t === "dark") return true;
  if (t === "light") return false;
  return !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
}
function applyTheme(t){
  if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
  else document.documentElement.removeAttribute("data-theme");
  const btn = $("theme-btn");
  if (btn){
    const dark = isDarkNow();
    btn.textContent = dark ? "☀️" : "🌙";
    btn.title = dark ? "Switch to light mode" : "Switch to dark mode";
  }
}
if ($("theme-btn")){
  $("theme-btn").onclick = () => {
    const next = isDarkNow() ? "light" : "dark";
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    applyTheme(next);
  };
}

// ---------- routing & PWA boot ----------
function routeFromHash(fromPop){
  const h = location.hash;
  let m = h.match(/^#p([34s])-d(\d)-(\d+)$/) || (h.match(/^#d(\d)-(\d+)$/) ? ["", "3", ...h.match(/^#d(\d)-(\d+)$/).slice(1)] : null);
  if (m && PROGRAMS[m[1]] && PROGRAMS[m[1]].days[m[2] - 1]){
    const pk = m[1], i = m[2] - 1;
    if (!PROGRAMS[pk].special) S.program = pk;
    if (!(A() && A().prog === pk && A().day === i)) S.active = {prog:pk, day:i, idx:0, sets:{}, weights:{}, editedWeights:{}, warm:{}, started:Date.now()};
    S.active.idx = Math.max(0, +m[3] - 1);
    save("active");
    startDay(i, pk, false);
    return;
  }
  if (h === "#history"){ openHistory(false, fromPop); return; }
  home(fromPop);
}

window.addEventListener("popstate", () => routeFromHash(true));

(function boot(){
  try { applyTheme(localStorage.getItem(THEME_KEY)); } catch (e) { applyTheme(null); }
  if (canCloud && "serviceWorker" in navigator){
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  cloudStart();
  const h = location.hash;
  if (h) routeFromHash(true);
  else { renderHome(); setView("home"); }
})();
