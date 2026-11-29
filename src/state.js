// Pure state, conflict-merging, sorting, and workout helpers.
// Works both in browser globals and in Node unit tests.

function blankState(){
  return {v:1, program:"3", programUpd:0, active:null, activeUpd:0, log:[], last:{}, del:{}, upd:0, wipedAt:0};
}

function normState(raw, programs){
  const progs = programs || (typeof PROGRAMS !== "undefined" ? PROGRAMS : null);
  const s = Object.assign(blankState(), raw || {});
  if (progs && (!progs[s.program] || progs[s.program].special)) s.program = "3";
  if (!Array.isArray(s.log)) s.log = [];
  s.log = s.log.filter(e => e && e.id && e.date);
  if (!s.last || typeof s.last !== "object") s.last = {};
  if (!s.del || typeof s.del !== "object") s.del = {};
  s.upd = +s.upd || 0;
  s.programUpd = raw && raw.programUpd != null ? (+raw.programUpd || 0) : s.upd;
  s.activeUpd = raw && raw.activeUpd != null ? (+raw.activeUpd || 0) : s.upd;
  s.wipedAt = +s.wipedAt || 0;
  if (s.active && progs && !(progs[s.active.prog] && progs[s.active.prog].days[s.active.day])) s.active = null;
  return s;
}

// Combine two copies of state without losing check-ins, edits, or deletions.
// program and active are resolved by their own timestamps so toggling a program on
// one device doesn't clobber an in-progress workout on another.
function mergeStates(a, b){
  const del = Object.assign({}, a.del), wipedAt = Math.max(a.wipedAt || 0, b.wipedAt || 0);
  Object.entries(b.del || {}).forEach(([k, t]) => { if (!del[k] || t > del[k]) del[k] = t; });
  const byId = {};
  (a.log || []).concat(b.log || []).forEach(e => {
    if (del[e.id] && !((e.rev || 0) > del[e.id])) return;
    if (wipedAt && Math.max(e.rev || 0, e.at || 0) < wipedAt) return;
    if (!byId[e.id] || (e.rev || 0) > (byId[e.id].rev || 0)) byId[e.id] = e;
  });
  const lastKey = v => (v.date || "") + ":" + String(v.at || 0).padStart(15, "0");
  const last = {};
  [a.last || {}, b.last || {}].forEach(L => Object.entries(L).forEach(([k, v]) => {
    if (!v || (wipedAt && (v.at || 0) < wipedAt)) return;
    if (!last[k] || lastKey(v) > lastKey(last[k])) last[k] = v;
  }));
  const sortObj = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  const aProgT = a.programUpd != null ? a.programUpd : (a.upd || 0);
  const bProgT = b.programUpd != null ? b.programUpd : (b.upd || 0);
  const aActT = a.activeUpd != null ? a.activeUpd : (a.upd || 0);
  const bActT = b.activeUpd != null ? b.activeUpd : (b.upd || 0);
  const progWin = bProgT > aProgT ? b : a;
  const actWin = bActT > aActT ? b : a;
  const upd = Math.max(a.upd || 0, b.upd || 0, aProgT, bProgT, aActT, bActT);
  return {
    v: 1,
    program: progWin.program,
    programUpd: Math.max(aProgT, bProgT),
    active: actWin.active,
    activeUpd: Math.max(aActT, bActT),
    log: Object.values(byId).sort((x, y) => x.id < y.id ? -1 : (x.id > y.id ? 1 : 0)),
    last: sortObj(last),
    del: sortObj(del),
    upd,
    wipedAt
  };
}

function sortLogEntries(log){
  return (log || []).slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (b.at || 0) - (a.at || 0));
}

// Extract only weights for exercises that were actually performed (at least 1 set ticked)
// or whose weight field was explicitly edited during this session.
function collectPerformedWeights(active, steps){
  const out = {};
  if (!active || !active.weights) return out;
  const sets = active.sets || {}, edited = active.editedWeights || {};
  (steps || []).forEach((s, idx) => {
    if (s.warm) return;
    const wk = s.wkey || s.ex;
    const val = (active.weights[wk] || "").trim();
    if (!val) return;
    let ticked = false;
    for (let i = 1; i <= (s.sets || 0); i++) {
      if (sets[idx + "-" + i]) { ticked = true; break; }
    }
    if (ticked || edited[wk]) out[wk] = val;
  });
  return out;
}

// Return recent weight history for a given exercise key from past check-ins (newest first).
function exerciseWeightHistory(log, wk, limit){
  const out = [];
  const cap = limit || 6;
  for (const e of sortLogEntries(log)) {
    const w = e.weights && e.weights[wk];
    if (w && String(w).trim()) {
      out.push({date: e.date, w: String(w).trim(), title: e.title || ""});
      if (out.length >= cap) break;
    }
  }
  return out;
}

// Parse timed doses like "2 × 20–40 sec" or "2 × 20–30 sec per side" -> {min, max, perSide}.
function parseTimedDose(dose){
  const m = String(dose || "").match(/(\d+)(?:\s*[–-]\s*(\d+))?\s*sec/i);
  if (!m) return null;
  const min = +m[1], max = m[2] ? +m[2] : min;
  return {min, max, perSide: /per side/i.test(dose)};
}

// Parse recommended rest duration in seconds after ticking a set of this step.
function recommendedRestSeconds(step){
  if (!step || step.warm) return 60;
  const isB = step.with && /B$/i.test(step.label || "");
  if (step.with) {
    const rest = step.rest || ["30 sec", "60–90 sec"];
    const txt = isB ? rest[1] : rest[0];
    if (/2\s*min/i.test(txt)) return 90;
    const m = txt.match(/(\d+)/);
    return m ? +m[1] : (isB ? 75 : 30);
  }
  const hm = String(step.how || "").match(/(\d+)\s*sec/i);
  return hm ? +hm[1] : 60;
}

// Find the step index of the paired exercise (e.g. "1A" -> index of "1B"), or -1.
function pairedStepIndex(steps, idx){
  const s = steps && steps[idx];
  if (!s || !s.with) return -1;
  return steps.findIndex(x => x && x.label === s.with);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    blankState, normState, mergeStates, sortLogEntries,
    collectPerformedWeights, exerciseWeightHistory,
    parseTimedDose, recommendedRestSeconds, pairedStepIndex
  };
}
