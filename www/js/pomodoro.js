// Pomodoro: 25 min focus, 5 min break, four rounds, then a 15 min long break.
// It runs on the task timer (js/timer.js), so the countdown shows in the island, the
// notification and the phone's own pill, like any task timer. The timer's task id is
// "pomodoro"; when a phase ends and you tap Done, the next phase starts.
import * as timer from './timer.js';

export const ID = 'pomodoro';
const KEY = 'ultrahabit-pomodoro';
export const LENGTHS = { focus: 25, short: 5, long: 15 };
export const ROUNDS = 4;

// { subject, round (1–4), phase: 'focus' | 'short' | 'long', focused (rounds finished today), day }
function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
function save(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export const state = () => load();

// The phone runs the Pomodoro too (Pomodoro.java), so the notification and widget can
// pause and skip. It gets our state with every start, and we take its state back.
timer.setNativeExtra((t) => (t.taskId === ID && load() ? { pomo: JSON.stringify(load()) } : {}));
timer.onNativePomo((json) => {
  try {
    const s = JSON.parse(json);
    if (s && s.phase) save({ ...load(), ...s });
  } catch {}
});

// Skip the rest of this phase and start the next one.
export const skip = (today) => next(today);
export const isActive = () => timer.current()?.taskId === ID;

const titleOf = (s) =>
  s.phase === 'focus' ? `Focus ${s.round}/${ROUNDS} · ${s.subject}` : s.phase === 'long' ? 'Long break · well done' : `Break · then focus ${s.round + 1}/${ROUNDS}`;

function run(s) {
  save(s);
  timer.start({ id: ID, title: titleOf(s) }, LENGTHS[s.phase]);
}

// Focus rounds finished today (for the card).
export function focusedToday(today) {
  const s = load();
  return s && s.day === today ? s.focused || 0 : 0;
}

export function begin(subject, today) {
  const old = load();
  const focused = old && old.day === today ? old.focused || 0 : 0;
  run({ subject: subject || 'Study', round: 1, phase: 'focus', focused, day: today });
}

// The current phase ended: move on and start the next one. Returns what just finished.
export function next(today) {
  const s = load();
  if (!s) return null;
  const was = s.phase;
  if (s.day !== today) {
    s.day = today;
    s.focused = 0;
  }
  if (s.phase === 'focus') {
    s.focused = (s.focused || 0) + 1;
    s.phase = s.round >= ROUNDS ? 'long' : 'short';
  } else if (s.phase === 'short') {
    s.round += 1;
    s.phase = 'focus';
  } else {
    // after the long break, a new set of four
    s.round = 1;
    s.phase = 'focus';
  }
  run(s);
  return was;
}

export function end() {
  if (isActive()) timer.stop();
  const s = load();
  if (s) save({ ...s, phase: 'focus', round: 1 });
}
