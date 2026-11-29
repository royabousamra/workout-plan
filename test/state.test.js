const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  blankState,
  normState,
  mergeStates,
  sortLogEntries,
  collectPerformedWeights,
  exerciseWeightHistory,
  parseTimedDose,
  recommendedRestSeconds,
  pairedStepIndex,
} = require("../src/state.js");

const ROOT = path.resolve(__dirname, "..");

function loadAppData() {
  const ctx = {};
  vm.createContext(ctx);
  for (const file of ["src/figures.js", "src/exercises.js", "src/programs.js"]) {
    const code = fs.readFileSync(path.join(ROOT, file), "utf8");
    vm.runInContext(code, ctx, { filename: file });
  }
  return vm.runInContext("({ FIG, EX, PROGRAMS, SPECIAL, dayName })", ctx);
}

test("normState preserves legacy v1 states by defaulting programUpd and activeUpd to upd", () => {
  const { PROGRAMS } = loadAppData();
  const legacy = {
    v: 1,
    program: "4",
    active: { prog: "4", day: 1, idx: 2, sets: { "1-1": true }, weights: {} },
    log: [{ id: "a", date: "2026-11-01", kind: "workout", title: "4-Day Day 1" }],
    last: { "Goblet squat": { w: "15 lb", date: "2026-11-01", at: 100 } },
    del: {},
    upd: 5000,
    wipedAt: 0,
  };
  const norm = normState(legacy, PROGRAMS);
  assert.equal(norm.program, "4");
  assert.equal(norm.programUpd, 5000);
  assert.equal(norm.activeUpd, 5000);
  assert.equal(norm.active.day, 1);
});

test("mergeStates resolves program and active independently so program toggle does not clobber active workout", () => {
  const phone = Object.assign(blankState(), {
    program: "3",
    programUpd: 1000,
    active: { prog: "3", day: 0, idx: 3, sets: { "1-1": true }, weights: {} },
    activeUpd: 3000,
    upd: 3000,
  });
  const laptop = Object.assign(blankState(), {
    program: "4",
    programUpd: 4000, // toggled program later on laptop
    active: null,
    activeUpd: 1000, // laptop did not touch active workout
    upd: 4000,
  });

  const merged = mergeStates(phone, laptop);
  assert.equal(merged.program, "4");
  assert.equal(merged.programUpd, 4000);
  assert.deepEqual(merged.active, phone.active);
  assert.equal(merged.activeUpd, 3000);
});

test("mergeStates merges logs, respects deletions, edits (rev), and wipedAt", () => {
  const a = Object.assign(blankState(), {
    log: [
      { id: "1", date: "2026-11-01", at: 100, title: "Old wiped" },
      { id: "2", date: "2026-11-05", at: 600, title: "Edited old", note: "v1", rev: 700 },
      { id: "3", date: "2026-11-06", at: 800, title: "Will be deleted" },
    ],
    last: {
      "Goblet squat": { w: "10 lb", date: "2026-11-01", at: 100 },
      "Plank": { w: "30s", date: "2026-11-06", at: 800 },
    },
    del: {},
    wipedAt: 0,
  });
  const b = Object.assign(blankState(), {
    log: [
      { id: "2", date: "2026-11-05", at: 600, title: "Edited new", note: "v2", rev: 900 },
      { id: "4", date: "2026-11-07", at: 1000, title: "New workout" },
    ],
    last: {
      "Goblet squat": { w: "12 lb", date: "2026-11-07", at: 1000 },
    },
    del: { "3": 950 },
    wipedAt: 500,
  });

  const merged = mergeStates(a, b);
  assert.deepEqual(merged.log.map(x => x.id), ["2", "4"]);
  assert.equal(merged.log.find(x => x.id === "2").note, "v2");
  assert.equal(merged.last["Goblet squat"].w, "12 lb");
  assert.equal(merged.last["Plank"].w, "30s");
  assert.equal(merged.del["3"], 950);
  assert.equal(merged.wipedAt, 500);
});

test("sortLogEntries sorts newest date first, breaking ties numerically by at", () => {
  const sorted = sortLogEntries([
    { id: "a", date: "2026-11-10", at: 10 },
    { id: "b", date: "2026-11-10" },
    { id: "c", date: "2026-11-10", at: 200 },
    { id: "d", date: "2026-11-11", at: 1 },
  ]);
  assert.deepEqual(sorted.map(x => x.id), ["d", "c", "a", "b"]);
});

test("collectPerformedWeights excludes un-ticked visited exercises unless explicitly edited", () => {
  const steps = [
    { warm: true, title: "Warm-up" },
    { label: "1A", ex: "Goblet squat", sets: 3 },
    { label: "1B", ex: "Band lat pulldown", sets: 3 },
    { label: "2A", ex: "Plank", sets: 2 },
  ];
  const active = {
    sets: { "1-1": true, "1-2": true }, // only step 1 ticked
    weights: {
      "Goblet squat": "15 lb",
      "Band lat pulldown": "green band", // prefilled on visit, 0 sets ticked
      "Plank": "35 sec", // 0 sets ticked, but explicitly edited
    },
    editedWeights: { "Plank": true },
  };
  assert.deepEqual(collectPerformedWeights(active, steps), {
    "Goblet squat": "15 lb",
    "Plank": "35 sec",
  });
});

test("exerciseWeightHistory returns recent weights newest-first", () => {
  const log = [
    { id: "1", date: "2026-11-01", at: 1, weights: { "Goblet squat": "8 lb" } },
    { id: "2", date: "2026-11-08", at: 2, weights: { "Plank": "30s" } },
    { id: "3", date: "2026-11-15", at: 3, weights: { "Goblet squat": "10 lb" } },
    { id: "4", date: "2026-11-22", at: 4, weights: { "Goblet squat": "12 lb" } },
  ];
  const hist = exerciseWeightHistory(log, "Goblet squat", 5);
  assert.deepEqual(hist.map(x => x.w), ["12 lb", "10 lb", "8 lb"]);
});

test("timed dose, rest seconds, and pair lookup helpers", () => {
  assert.deepEqual(parseTimedDose("2 × 20–40 sec"), { min: 20, max: 40, perSide: false });
  assert.deepEqual(parseTimedDose("2 × 20–30 sec per side"), { min: 20, max: 30, perSide: true });
  assert.equal(parseTimedDose("3 × 10–12"), null);

  assert.equal(recommendedRestSeconds({ label: "1A", with: "1B" }), 30);
  assert.equal(recommendedRestSeconds({ label: "1B", with: "1A" }), 60);
  assert.equal(recommendedRestSeconds({ label: "2A", with: "2B", rest: ["60 sec", "90 sec–2 min"] }), 60);
  assert.equal(recommendedRestSeconds({ label: "2B", with: "2A", rest: ["60 sec", "90 sec–2 min"] }), 90);

  const steps = [{ warm: true }, { label: "1A", with: "1B" }, { label: "1B", with: "1A" }, { label: "Finisher" }];
  assert.equal(pairedStepIndex(steps, 1), 2);
  assert.equal(pairedStepIndex(steps, 2), 1);
  assert.equal(pairedStepIndex(steps, 3), -1);
});

test("all program exercises exist in EX and FIG and render valid SVG frames", () => {
  const { FIG, EX, PROGRAMS } = loadAppData();
  for (const [pk, prog] of Object.entries(PROGRAMS)) {
    for (const d of prog.days) {
      for (const s of d.steps) {
        if (s.warm) continue;
        assert.ok(EX[s.ex], `Missing EX entry for "${s.ex}" in program ${pk}`);
        assert.ok(FIG.ANIM[s.ex], `Missing FIG animation for "${s.ex}" in program ${pk}`);
        for (const u of [0, 0.5, 1]) {
          const svg = FIG.render(s.ex, u, 1);
          assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"), `Invalid SVG for ${s.ex} at u=${u}`);
          assert.ok(!svg.includes("NaN"), `NaN coordinate in SVG for ${s.ex} at u=${u}`);
        }
      }
    }
  }
});
