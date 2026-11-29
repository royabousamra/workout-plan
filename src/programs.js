// The two programs (plus the special days). "sets" is the number of check buttons.
// Optional step fields: rest = [after A, after B] for a pair, how = text for an unpaired step,
// tip = a note for this day, bone = what the move loads (bone day), wkey = separate "what you used" memory.
const PROGRAMS = {
  "3": {name:"3-Day", schedule:"for example Mon / Wed / Fri", days:[
    {key:"Day 1", title:"Full body A", sub:"Squat, row, push, hinge, triceps, core+back", steps:[
      {label:"1A", ex:"Goblet squat", dose:"3 × 10–12", sets:3, with:"1B"},
      {label:"1B", ex:"Staggered-stance one-arm row", dose:"3 × 10–12 per side", sets:3, with:"1A"},
      {label:"2A", ex:"Knee push-up", dose:"3 × 6–12", sets:3, with:"2B"},
      {label:"2B", ex:"Dumbbell Romanian deadlift", dose:"3 × 10–12", sets:3, with:"2A"},
      {label:"3A", ex:"Overhead triceps extension", dose:"3 × 12–15", sets:3, with:"3B"},
      {label:"3B", ex:"Band lat pulldown", dose:"3 × 10–12", sets:3, with:"3A"},
      {label:"Finisher", ex:"Renegade row", dose:"2 × 6–8 per side", sets:2}]},
    {key:"Day 2", title:"Full body B", sub:"Lunge, row, curl-to-press, glutes, face pull, core", steps:[
      {label:"1A", ex:"Reverse lunge", dose:"3 × 8–10 per leg", sets:3, with:"1B"},
      {label:"1B", ex:"Bent-over two-arm dumbbell row", dose:"3 × 10–12", sets:3, with:"1A"},
      {label:"2A", ex:"Dumbbell curl-to-press", dose:"3 × 8–12", sets:3, with:"2B"},
      {label:"2B", ex:"Glute bridge with band", dose:"3 × 12–15", sets:3, with:"2A"},
      {label:"3A", ex:"Band face pull", dose:"3 × 12–15", sets:3, with:"3B"},
      {label:"3B", ex:"Close-grip floor press", dose:"3 × 10–12", sets:3, with:"3A"},
      {label:"Finisher", ex:"Suitcase march", dose:"2 × 30–40 sec per side", sets:2}]},
    {key:"Day 3", title:"Full body C", sub:"Thruster, pulldown, triceps push-up, hinge, lateral lunge", steps:[
      {label:"1A", ex:"Dumbbell thruster", dose:"3 × 8–12", sets:3, with:"1B"},
      {label:"1B", ex:"Band lat pulldown", dose:"3 × 10–12", sets:3, with:"1A"},
      {label:"2A", ex:"Close-grip push-up", dose:"3 × 8–12", sets:3, with:"2B"},
      {label:"2B", ex:"Dumbbell Romanian deadlift", dose:"3 × 10–12", sets:3, with:"2A"},
      {label:"3A", ex:"Staggered-stance one-arm row", dose:"3 × 8–12 per side", sets:3, with:"3B"},
      {label:"3B", ex:"Lateral lunge", dose:"3 × 8–10 per side", sets:3, with:"3A"},
      {label:"Finisher", ex:"Farmer's march", dose:"3 × 30–45 sec", sets:3}]}
  ]},
  "4": {name:"4-Day", schedule:"for example Mon / Tue / Thu / Fri", days:[
    {key:"Day 1", title:"Upper A", sub:"Pulldown, push-up, row, curl-to-press, triceps, face pull", steps:[
      {label:"1A", ex:"Band lat pulldown", dose:"3 × 10–12", sets:3, with:"1B"},
      {label:"1B", ex:"Knee push-up", dose:"3 × 6–12", sets:3, with:"1A"},
      {label:"2A", ex:"Staggered-stance one-arm row", dose:"3 × 10–12 per side", sets:3, with:"2B"},
      {label:"2B", ex:"Dumbbell curl-to-press", dose:"3 × 8–12", sets:3, with:"2A"},
      {label:"3A", ex:"Overhead triceps extension", dose:"3 × 12–15", sets:3, with:"3B"},
      {label:"3B", ex:"Band face pull", dose:"3 × 12–15", sets:3, with:"3A"},
      {label:"Finisher", ex:"Renegade row", dose:"2 × 6–8 per side", sets:2}]},
    {key:"Day 2", title:"Lower A", sub:"Squat, bridge, hinge, lateral lunge, lunge, suitcase carry", steps:[
      {label:"1A", ex:"Goblet squat", dose:"3 × 10–12", sets:3, with:"1B"},
      {label:"1B", ex:"Glute bridge with band", dose:"3 × 12–15", sets:3, with:"1A"},
      {label:"2A", ex:"Dumbbell Romanian deadlift", dose:"3 × 10–12", sets:3, with:"2B"},
      {label:"2B", ex:"Lateral lunge", dose:"3 × 8–10 per side", sets:3, with:"2A"},
      {label:"3A", ex:"Reverse lunge", dose:"3 × 8–10 per leg", sets:3, with:"3B"},
      {label:"3B", ex:"Dead bug", dose:"2 × 8 per side", sets:2, with:"3A"},
      {label:"Finisher", ex:"Suitcase march", dose:"2 × 30–40 sec per side", sets:2}]},
    {key:"Day 3", title:"Upper B", sub:"Row, close-grip push-up, pulldown, floor press, face pull, triceps", steps:[
      {label:"1A", ex:"Bent-over two-arm dumbbell row", dose:"3 × 10–12", sets:3, with:"1B"},
      {label:"1B", ex:"Close-grip push-up", dose:"3 × 6–12", sets:3, with:"1A"},
      {label:"2A", ex:"Band lat pulldown", dose:"3 × 10–12", sets:3, with:"2B"},
      {label:"2B", ex:"Close-grip floor press", dose:"3 × 10–12", sets:3, with:"2A"},
      {label:"3A", ex:"Band face pull", dose:"3 × 12–15", sets:3, with:"3B"},
      {label:"3B", ex:"Overhead triceps extension", dose:"3 × 12–15", sets:3, with:"3A"},
      {label:"Finisher", ex:"Farmer's march", dose:"3 × 30–45 sec", sets:3}]},
    {key:"Day 4", title:"Lower B", sub:"Split squat, suitcase core, single-leg RDL, lateral lunge, sumo squat", steps:[
      {label:"1A", ex:"Split squat", dose:"3 × 8–10 per leg", sets:3, with:"1B"},
      {label:"1B", ex:"Suitcase march", dose:"2 × 30 sec per side", sets:2, with:"1A"},
      {label:"2A", ex:"Single-leg Romanian deadlift", dose:"3 × 8 per leg", sets:3, with:"2B"},
      {label:"2B", ex:"Lateral lunge", dose:"3 × 8–10 per side", sets:3, with:"2A"},
      {label:"3A", ex:"Sumo goblet squat", dose:"3 × 10–12", sets:3, with:"3B"},
      {label:"3B", ex:"Single-leg glute bridge", dose:"3 × 10 per side", sets:3, with:"3A"},
      {label:"Finisher", ex:"Bird dog", dose:"2 × 8 per side", sets:2}]}
  ]},
  // Special days sit outside the rotation: they're logged as workouts (so they count toward the week)
  // under their own key "s", so they never change "Next up" and can't be picked as the program.
  "s": {name:"Special", special:true, days:[
    {key:"Upper body", title:"Chest & back focus", sub:"Chest, the bra-line back, under the arms and posture", warm:WARM_UPPER, about:[
      "<b>What it works:</b> every muscle under the bra line. The chest in front, the lats and mid-back behind, the muscle along the side of your ribs under your arm, and the backs of your shoulders.",
      "<b>The honest part:</b> no exercise burns fat off one spot. Where fat comes off first is mostly down to your genes, and overall fat loss (your eating, your plan and your walks) is what shrinks this area. What this day adds is firmer muscle underneath and shoulders that sit back, so the area looks smoother and more lifted as the fat goes.",
      "<b>When:</b> once a week, on top of your plan or in place of one of its days. If your back or arms are still sore from an upper-body workout, wait a day.",
      "<b>How:</b> lower slowly and hold each squeeze for 1–2 seconds. When you reach the top of the rep range on every set, go up in weight or band."
    ], steps:[
      {label:"1A", ex:"Dumbbell floor press", dose:"3 × 8–12", sets:3, with:"1B"},
      {label:"1B", ex:"Band lat pulldown", dose:"3 × 10–12", sets:3, with:"1A",
        tip:"<b>The main muscle under your bra strap.</b> Pull your elbows down into your sides and hold the squeeze for 2 seconds."},
      {label:"2A", ex:"Dumbbell pullover", dose:"3 × 10–12", sets:3, with:"2B",
        tip:"<b>Front and back of the bra line in one move:</b> chest, lats and the muscle along the side of your ribs."},
      {label:"2B", ex:"Staggered-stance one-arm row", dose:"3 × 10–12 per side", sets:3, with:"2A",
        tip:"<b>Pull toward your hip, not your armpit.</b> Driving the elbow back past your ribs works the lat, the bra-line muscle, more than the upper back."},
      {label:"3A", ex:"Split-stance band chest press", dose:"3 × 10–12", sets:3, with:"3B",
        tip:"<b>Move your door anchor to chest height</b> for this pair — both 3A and 3B use the exact same anchor spot (just turn around)."},
      {label:"3B", ex:"Band face pull", dose:"3 × 12–15", sets:3, with:"3A",
        tip:"<b>Posture muscles:</b> turn to face the door using the same chest-height anchor. Hits rear shoulders, mid-back, rotator cuff and biceps."},
      {label:"Finisher", ex:"Knee push-up", dose:"2 × as many as you can", sets:2,
        how:"Do as many clean reps as you can, rest 60 seconds, then go again. End a set when your hips start to sag.",
        tip:"<b>Push the floor away at the top</b> so your shoulder blades spread apart. That works the muscle along the side of your ribs, under your arm."}]},
    {key:"GLP-1", title:"Bone builder", sub:"Heavier lifts, jumps and back strength to protect bone density on a GLP-1", warm:WARM_BONE, about:[
      "<b>Why:</b> losing weight fast, including on a GLP-1, takes some muscle and bone along with the fat, mostly at the hips and spine. Bone stays strong when it's loaded, and heavy lifting and quick impacts like jumping are the strongest signals you can give it. In a 2024 trial, people taking a GLP-1 alone lost more hip and spine bone than people who exercised, and combining the two kept bone density steady.",
      "<b>How:</b> go heavier than on your plan's days. Pick weights where 6–8 reps is all you can do with clean form. Lower with control, come up fast, and rest longer between rounds.",
      "<b>When:</b> 1–2 times a week, on top of your plan or in place of one of its days, with a day off from heavy leg work after it. The jumps alone (3 × 10) take two minutes and are good on most days.",
      "<b>Safety:</b> if you've been told you have osteoporosis, or you've broken a bone in a minor fall, check with your doctor or a physical therapist before the jumps and heavy lifts. On low-appetite days, eat something with protein beforehand, sip water, and stop if you feel dizzy or shaky.",
      "<b>Food:</b> muscle and bone need building blocks. Eat protein at every meal, and ask your doctor about calcium, vitamin D and whether a bone density (DEXA) scan makes sense for you."
    ], steps:[
      {label:"1A", ex:"Jump and land", dose:"3 × 10 jumps", sets:3, with:"1B", bone:"Hips & spine",
        tip:"<b>Impact is a strong signal for bone.</b> Small jumps with soft, controlled landings are enough. Do the heel drops (below) instead if you have osteoporosis or sore joints, or if you leak a little when you jump."},
      {label:"1B", ex:"Floor back extension", dose:"3 × 8–10", sets:3, with:"1A", bone:"Spine",
        tip:"<b>Strong back muscles support your spine</b> and help you stand tall. Small and slow: it isn't about how high you lift."},
      {label:"2A", ex:"Goblet squat", dose:"3 × 6–8 heavy", sets:3, with:"2B", rest:["60 sec", "90 sec–2 min"], bone:"Hips & spine", wkey:"Goblet squat (heavy)",
        tip:"<b>Heavier than your plan days:</b> rep 8 should be hard. Lower in 2–3 seconds, then stand up fast. If your heaviest dumbbell is too easy, pause for 3 seconds at the bottom of each rep."},
      {label:"2B", ex:"Dumbbell overhead press", dose:"3 × 6–8 heavy", sets:3, with:"2A", rest:["60 sec", "90 sec–2 min"], bone:"Spine & wrists", wkey:"Dumbbell overhead press (heavy)",
        tip:"<b>Go heavy:</b> pressing overhead loads your spine and arms, which is the point today. Stand tall with your ribs down and glutes squeezed."},
      {label:"3A", ex:"Dumbbell Romanian deadlift", dose:"3 × 6–8 heavy", sets:3, with:"3B", rest:["60 sec", "90 sec–2 min"], bone:"Hips & spine", wkey:"Dumbbell Romanian deadlift (heavy)",
        tip:"<b>Your heaviest lift today.</b> Use your heaviest dumbbells, or add the platform band on top. Lower with control, then squeeze your glutes to stand up fast."},
      {label:"3B", ex:"Lateral lunge", dose:"3 × 6–8 per side", sets:3, with:"3A", rest:["60 sec", "90 sec–2 min"], bone:"Hips",
        tip:"<b>Side-to-side loads your hips from a new direction,</b> which bone responds to. Hold your goblet squat dumbbell if you can."},
      {label:"Finisher", ex:"Farmer's march", dose:"3 × 30–45 sec heavy", sets:3, bone:"Hips, spine & grip", wkey:"Farmer's march (heavy)",
        how:"Rest 60 seconds between rounds.",
        tip:"<b>Carry the heaviest dumbbells you can hold</b> for 30 seconds while standing tall. Heavy carries load your hips, spine and grip."}]}
  ]}
};
Object.values(PROGRAMS).forEach(p => p.days.forEach(d => d.steps.unshift(d.warm || WARM)));
const SPECIAL = "s";
// "3-Day Day 1: Full body A" for plan days, "Special day: Bone builder" for special days
function dayName(pk, i){ const p = PROGRAMS[pk], d = p.days[i]; return p.special ? "Special day: " + d.title : p.name + " " + d.key + ": " + d.title; }

const FEELS = [["easy","😌 Easy"],["good","💪 Just right"],["hard","🥵 Hard"]];
const FEEL_TXT = Object.fromEntries(FEELS);
