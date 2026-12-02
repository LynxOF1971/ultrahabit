// Gym plan: pick a goal, get a fixed weekly routine, and a guide for every exercise.
//
//   Muscle gain  5 days: Push, Pull, Legs, Push, Pull (weekend off)
//   Fat loss     6 days: full body strength 3×, intervals, steady cardio, a long walk
//   Cardio       5 days: intervals, easy, core, tempo, long session
//
// Saved on this phone (localStorage), like the theme. Finished workouts are kept for
// 60 days so the week strip and the reminder know what's done.
import * as D from './dates.js';

const KEY = 'ultrahabit-gym';

export const GOALS = {
  muscle: { name: 'Muscle gain', blurb: 'Push, pull and legs. 5 days a week, heavy and steady.', days: 5 },
  fat: { name: 'Fat loss', blurb: 'Full body strength plus cardio. 6 days, one long walk.', days: 6 },
  cardio: { name: 'Cardio', blurb: 'Build your engine. Intervals, tempo and one long session.', days: 5 },
};

// Monday first. null = rest day.
const WEEKS = {
  muscle: ['push-a', 'pull-a', 'legs', 'push-b', 'pull-b', null, null],
  fat: ['full-a', 'hiit', 'full-b', 'zone2', 'full-a', 'long-walk', null],
  cardio: ['intervals', 'easy', 'core', 'tempo', null, 'long', null],
};

// sets × reps (or time), rest in seconds between sets.
export const WORKOUTS = {
  'push-a': { short: 'Push', name: 'Push day', focus: 'Chest, shoulders, triceps', items: [['bench', 4, '6–8', 120], ['ohp', 3, '8–10', 90], ['incline-db', 3, '10', 90], ['lateral', 3, '12–15', 60], ['pushdown', 3, '12', 60]] },
  'push-b': { short: 'Push', name: 'Push day', focus: 'Chest, shoulders, triceps', items: [['incline-db', 4, '8', 90], ['db-press', 3, '10', 90], ['fly', 3, '12', 60], ['lateral', 4, '15', 60], ['oh-ext', 3, '12', 60], ['dips', 3, 'as many as clean', 90]] },
  'pull-a': { short: 'Pull', name: 'Pull day', focus: 'Back, rear shoulders, biceps', items: [['deadlift', 3, '5', 150], ['pullup', 3, '6–10', 120], ['row', 3, '8', 90], ['facepull', 3, '15', 60], ['curl', 3, '12', 60]] },
  'pull-b': { short: 'Pull', name: 'Pull day', focus: 'Back, rear shoulders, biceps', items: [['pulldown', 4, '10', 90], ['cable-row', 3, '10', 90], ['db-row', 3, '10 each side', 60], ['rear-fly', 3, '15', 60], ['hammer', 3, '12', 60]] },
  legs: { short: 'Legs', name: 'Leg day', focus: 'Quads, hamstrings, glutes, calves', items: [['squat', 4, '6–8', 150], ['rdl', 3, '8–10', 120], ['leg-press', 3, '12', 90], ['leg-curl', 3, '12', 60], ['calf', 4, '15', 60], ['plank', 3, '45 s', 45]] },
  'full-a': { short: 'Full A', name: 'Full body A', focus: 'Every big muscle, short rests', items: [['goblet', 3, '12', 60], ['db-bench', 3, '10', 60], ['pulldown', 3, '12', 60], ['rdl', 3, '10', 60], ['plank', 3, '40 s', 40], ['swing', 3, '15', 45]] },
  'full-b': { short: 'Full B', name: 'Full body B', focus: 'Every big muscle, short rests', items: [['leg-press', 3, '12', 60], ['db-press', 3, '10', 60], ['cable-row', 3, '12', 60], ['lunge', 3, '10 each leg', 60], ['climbers', 3, '30 s', 30]] },
  hiit: { short: 'HIIT', name: 'Intervals', focus: 'Short hard efforts, burns a lot', items: [['warmup', 1, '5 min', 0], ['sprints', 10, '30 s hard · 60 s easy', 0], ['cooldown', 1, '5 min', 0]] },
  zone2: { short: 'Steady', name: 'Steady cardio', focus: 'Easy pace you could talk at', items: [['incline-walk', 1, '35 min', 0], ['dead-bug', 3, '10 each side', 30]] },
  'long-walk': { short: 'Walk', name: 'Long walk', focus: 'Outside if you can', items: [['walk', 1, '45–60 min', 0]] },
  intervals: { short: 'Sprint', name: 'Run intervals', focus: 'Speed and lungs', items: [['warmup', 1, '8 min', 0], ['run-intervals', 6, '2 min fast · 2 min easy', 0], ['cooldown', 1, '5 min', 0]] },
  easy: { short: 'Easy', name: 'Easy cardio', focus: 'Build the base, keep it easy', items: [['bike', 1, '35–40 min', 0], ['hip-stretch', 2, '40 s each side', 0]] },
  core: { short: 'Core', name: 'Core & mobility', focus: 'Strong middle, loose hips', items: [['plank', 3, '45 s', 30], ['dead-bug', 3, '10 each side', 30], ['glute-bridge', 3, '15', 30], ['climbers', 3, '30 s', 30], ['hip-stretch', 2, '45 s each side', 0]] },
  tempo: { short: 'Tempo', name: 'Tempo', focus: 'Comfortably hard, steady', items: [['warmup', 1, '8 min', 0], ['tempo-run', 1, '20 min', 0], ['cooldown', 1, '5 min', 0]] },
  long: { short: 'Long', name: 'Long session', focus: 'Go long and easy', items: [['long-cardio', 1, '45–75 min', 0]] },
};

// How to do each one: 3 short steps and a tip.
export const EXERCISES = {
  bench: { name: 'Bench press', how: ['Lie with eyes under the bar, feet flat, shoulder blades squeezed.', 'Lower the bar to mid-chest, elbows about 45° from your body.', 'Press up and slightly back until arms are straight.'], tip: 'Use a spotter or safety pins when it gets heavy.' },
  ohp: { name: 'Overhead press', how: ['Bar on front shoulders, hands just outside shoulders.', 'Brace your stomach and squeeze your glutes.', 'Press straight up, move your head back then through.'], tip: "Don't lean back. Lighter is fine." },
  'incline-db': { name: 'Incline dumbbell press', how: ['Bench at 30°. Dumbbells at chest, palms forward.', 'Press up until they nearly touch.', 'Lower slowly to a deep stretch.'], tip: 'Builds the upper chest.' },
  lateral: { name: 'Lateral raise', how: ['Light dumbbells at your sides, slight bend in elbows.', 'Raise out to the sides to shoulder height.', 'Lower slowly over 2 seconds.'], tip: 'Lead with your elbows, not your hands.' },
  pushdown: { name: 'Triceps pushdown', how: ['Cable at the top, rope or bar, elbows at your sides.', 'Push down until arms are straight.', 'Let it come back up to your chest slowly.'], tip: 'Elbows stay still the whole time.' },
  fly: { name: 'Chest fly', how: ['Cable or machine, slight bend in elbows.', 'Bring hands together in a wide hug.', 'Open back up until you feel a chest stretch.'], tip: 'Think "hug a tree".' },
  'db-press': { name: 'Dumbbell shoulder press', how: ['Sit tall, dumbbells at ear height.', 'Press up until arms are straight.', 'Lower back to ear height.'], tip: 'Keep your back against the bench.' },
  'oh-ext': { name: 'Overhead triceps extension', how: ['Hold one dumbbell with both hands above your head.', 'Bend elbows to lower it behind your head.', 'Straighten your arms back up.'], tip: 'Elbows point forward, not out.' },
  dips: { name: 'Dips', how: ['Support yourself on the bars, arms straight.', 'Lean forward a little and lower until elbows are at 90°.', 'Push back up.'], tip: 'Use the assisted machine if needed.' },
  deadlift: { name: 'Deadlift', how: ['Bar over mid-foot, grip just outside your legs.', 'Flat back, chest up, pull the slack out of the bar.', 'Push the floor away, stand tall, then lower the same way.'], tip: 'The bar stays touching your legs.' },
  pullup: { name: 'Pull-ups', how: ['Hang with hands a bit wider than shoulders.', 'Pull your chest toward the bar, elbows down.', 'Lower all the way down under control.'], tip: 'Use a band or the assisted machine if you need help.' },
  row: { name: 'Barbell row', how: ['Hinge forward to about 45°, back flat.', 'Pull the bar to your lower ribs.', 'Lower until arms are straight.'], tip: "Don't swing your body to lift it." },
  facepull: { name: 'Face pull', how: ['Rope at face height on a cable.', 'Pull toward your forehead, hands apart.', 'Squeeze your upper back, return slowly.'], tip: 'Great for shoulder health.' },
  curl: { name: 'Biceps curl', how: ['Stand tall, dumbbells or bar, palms up.', 'Curl up without moving your elbows.', 'Lower slowly all the way.'], tip: 'No swinging.' },
  pulldown: { name: 'Lat pulldown', how: ['Grip a bit wider than shoulders, thighs under the pad.', 'Pull the bar to your upper chest, elbows down.', 'Let it rise until arms are straight.'], tip: 'Lean back only a little.' },
  'cable-row': { name: 'Seated cable row', how: ['Sit tall, knees soft, handle in both hands.', 'Pull to your belly, squeeze shoulder blades.', 'Reach forward slowly.'], tip: "Don't round your back." },
  'db-row': { name: 'One-arm dumbbell row', how: ['One knee and hand on a bench, back flat.', 'Pull the dumbbell toward your hip.', 'Lower to a full stretch.'], tip: 'Pull with your elbow.' },
  'rear-fly': { name: 'Rear delt fly', how: ['Bend forward, light dumbbells hanging down.', 'Raise out to the sides, arms almost straight.', 'Lower slowly.'], tip: 'Very light weight works best.' },
  hammer: { name: 'Hammer curl', how: ['Dumbbells at your sides, palms facing in.', 'Curl up, keeping palms facing in.', 'Lower slowly.'], tip: 'Builds forearms too.' },
  squat: { name: 'Squat', how: ['Bar on upper back, feet shoulder-width, toes slightly out.', 'Sit down and back until thighs are at least parallel.', 'Drive up through your whole foot.'], tip: 'Knees follow your toes. Use the safety bars.' },
  rdl: { name: 'Romanian deadlift', how: ['Stand holding the bar, knees slightly bent.', 'Push hips back, bar slides down your legs.', 'Stop at a hamstring stretch, then stand up.'], tip: 'Back stays flat. It\'s a hip hinge, not a squat.' },
  'leg-press': { name: 'Leg press', how: ['Feet shoulder-width in the middle of the plate.', 'Lower until knees are near your chest.', 'Press back up, not locking your knees.'], tip: 'Lower back stays on the seat.' },
  'leg-curl': { name: 'Leg curl', how: ['Pad just above your heels.', 'Curl your heels toward your glutes.', 'Lower slowly.'], tip: 'Pause a second at the top.' },
  calf: { name: 'Calf raise', how: ['Balls of feet on a step, heels hanging.', 'Rise up as high as you can.', 'Lower to a deep stretch.'], tip: 'Pause at the top and the bottom.' },
  plank: { name: 'Plank', how: ['Forearms on the floor, elbows under shoulders.', 'Body in one straight line, squeeze glutes.', 'Hold and breathe.'], tip: "Don't let your hips sag." },
  goblet: { name: 'Goblet squat', how: ['Hold one dumbbell at your chest.', 'Squat down between your knees, chest up.', 'Stand back up.'], tip: 'Best squat to learn with.' },
  'db-bench': { name: 'Dumbbell bench press', how: ['Lie on a flat bench, dumbbells at your chest.', 'Press up until arms are straight.', 'Lower slowly to chest level.'], tip: 'Safer than the bar when training alone.' },
  lunge: { name: 'Walking lunge', how: ['Dumbbells at your sides, step forward.', 'Lower until the back knee nearly touches the floor.', 'Push up and step into the next lunge.'], tip: 'Front knee stays over your foot.' },
  climbers: { name: 'Mountain climbers', how: ['Start in a push-up position.', 'Drive knees to your chest one at a time.', 'Keep a fast steady rhythm.'], tip: 'Hips stay low.' },
  swing: { name: 'Kettlebell swing', how: ['Kettlebell between your feet, hinge at hips.', 'Hike it back, then snap your hips forward.', 'Let it float to chest height, then hinge again.'], tip: 'Power comes from hips, not arms.' },
  warmup: { name: 'Warm-up', how: ['Easy pace on bike, rower or treadmill.', 'Speed up a little each minute.', 'Finish ready to work hard.'], tip: 'Add arm and leg swings.' },
  sprints: { name: 'Bike or rower sprints', how: ['Go as hard as you can for 30 seconds.', 'Go very easy for 60 seconds.', 'Repeat for every round.'], tip: 'Hard means you could not talk.' },
  cooldown: { name: 'Cool-down', how: ['Easy pace for a few minutes.', 'Let your breathing settle.', 'Finish with a short stretch.'], tip: "Don't stop suddenly." },
  'incline-walk': { name: 'Incline treadmill walk', how: ['Set incline 8–12%, speed about 5 km/h.', "Walk without holding the rails.", 'Stay at a pace you can talk at.'], tip: 'This is easy fat burning.' },
  'dead-bug': { name: 'Dead bug', how: ['Lie on your back, arms up, knees bent at 90°.', 'Lower the opposite arm and leg slowly.', 'Return and switch sides.'], tip: 'Lower back stays pressed down.' },
  walk: { name: 'Brisk walk', how: ['Walk at a pace a little faster than normal.', 'Swing your arms, stand tall.', 'Keep going for the whole time.'], tip: 'Podcast or music makes it fly by.' },
  'run-intervals': { name: 'Run intervals', how: ['Run fast for 2 minutes, but not a sprint.', 'Walk or jog easy for 2 minutes.', 'Repeat for every round.'], tip: 'Every fast part at the same speed.' },
  bike: { name: 'Easy bike', how: ['Bike, cross-trainer or easy jog.', 'Pace you can talk in full sentences.', 'Keep it steady the whole time.'], tip: 'Easy days make the hard days better.' },
  'hip-stretch': { name: 'Hip flexor stretch', how: ['Kneel on one knee, other foot in front.', 'Squeeze your glute and shift forward.', 'Hold, then switch sides.'], tip: 'Great after sitting all day.' },
  'glute-bridge': { name: 'Glute bridge', how: ['Lie on your back, knees bent, feet flat.', 'Push through heels and lift your hips.', 'Squeeze at the top, lower slowly.'], tip: 'Ribs down, no arching.' },
  'tempo-run': { name: 'Tempo run', how: ['Run at a comfortably hard pace.', 'You can say a few words, not a sentence.', 'Hold the same pace to the end.'], tip: 'Treadmill, bike or rower all work.' },
  'long-cardio': { name: 'Long cardio', how: ['Run, bike or swim at an easy pace.', 'Drink water if it\'s over an hour.', 'Finish feeling you could do more.'], tip: 'Slow is the point today.' },
};

export const videoLink = (exerciseId) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to do ${EXERCISES[exerciseId]?.name || exerciseId} proper form`)}`;

// ── saved plan ──

export function loadPlan() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    return p && GOALS[p.goal] ? { remindAt: '18:00', done: {}, ...p } : null;
  } catch {
    return null;
  }
}

function save(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}

export function choose(goal) {
  const p = { ...(loadPlan() || { done: {}, remindAt: '18:00' }), goal };
  save(p);
  return p;
}

export function stopPlan() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export function setRemindAt(time) {
  const p = loadPlan();
  if (!p || !/^\d{2}:\d{2}$/.test(time)) return p;
  p.remindAt = time;
  save(p);
  return p;
}

// Marks a day's workout done (or not), keeping only the last 60 days.
export function markDone(day, done = true) {
  const p = loadPlan();
  if (!p) return null;
  if (done) p.done[day] = true;
  else delete p.done[day];
  const oldest = D.addDays(day, -60);
  for (const d of Object.keys(p.done)) if (d < oldest) delete p.done[d];
  save(p);
  return p;
}

// 0 = Monday … 6 = Sunday
const weekdayIndex = (day) => (new Date(`${day}T12:00:00`).getDay() + 6) % 7;

// The workout planned for a day: { id, ...workout } or null on rest days.
export function workoutFor(plan, day) {
  if (!plan) return null;
  const id = WEEKS[plan.goal][weekdayIndex(day)];
  return id ? { id, ...WORKOUTS[id] } : null;
}

// This week, Monday to Sunday: [{ day, workout, done }]
export function week(plan, today) {
  const monday = D.addDays(today, -weekdayIndex(today));
  return Array.from({ length: 7 }, (_, i) => {
    const day = D.addDays(monday, i);
    return { day, workout: workoutFor(plan, day), done: !!plan?.done[day] };
  });
}

// Roughly how long a workout takes, in minutes.
export function minutes(workout) {
  let s = 0;
  for (const [, sets, reps, rest] of workout.items) {
    const m = String(reps).match(/(\d+)\s*min/);
    if (m) s += Number(m[1]) * 60 * sets;
    else s += sets * (45 + rest);
  }
  return Math.max(10, Math.round(s / 60 / 5) * 5);
}

// For the reminder: { 'YYYY-MM-DD': { title, body } } on training days not done yet.
export function reminders(days) {
  const plan = loadPlan();
  const out = {};
  if (!plan) return out;
  for (const day of days) {
    const w = workoutFor(plan, day);
    if (!w || plan.done[day]) continue;
    out[day] = {
      at: plan.remindAt,
      title: `Gym today · ${w.name}`,
      body: `${w.focus}. ${w.items.length} exercises, about ${minutes(w)} min. Open UltraHabit for the guide.`,
    };
  }
  return out;
}
