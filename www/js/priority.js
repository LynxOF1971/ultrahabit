// Priority tasks: up to three tasks you pin until they're done.
//
// In the app they sit at the top of Today, in the order you pinned them, and they never
// slip into Past: at a new day they come along to today (app.js carryPriority).
// On Android each one is also an ongoing notification that comes back if swiped away and
// shows on the lock screen. The first is a Live Update on Android 16+ (status-bar chip,
// always-on display, the camera pill on ColorOS) named with one word from the task:
// "Go bazar and buy fruits" → "Fruits". See PriorityTask.java.
//
// Saved on this phone, like the theme: [{ taskId, title }]  (older versions: one { taskId, title })
import { currentTheme } from './theme.js';

const KEY = 'ultrahabit-priority';
export const MAX = 3;

function native() {
  const C = window.Capacitor;
  if (!C?.isNativePlatform?.() || C.getPlatform?.() !== 'android') return null;
  return (C.registerPlugin ? C.registerPlugin('FocusTimer') : C.Plugins?.FocusTimer) || null;
}

export function list() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (Array.isArray(p)) return p.filter((x) => x && x.taskId).slice(0, MAX);
    return p && p.taskId ? [p] : [];
  } catch {
    return [];
  }
}

export const current = () => list()[0] || null;
export const isPriority = (taskId) => list().some((p) => p.taskId === taskId);
export const rank = (taskId) => list().findIndex((p) => p.taskId === taskId); // 0, 1, 2 or -1
export const isFull = () => list().length >= MAX;

function save(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items.slice(0, MAX)));
  } catch {}
  push(items);
}

function push(items) {
  native()
    ?.prioritySet({
      items: items.slice(0, MAX).map((p) => ({ taskId: p.taskId, title: p.title, label: keyword(p.title) })),
      color: currentTheme().hex,
    })
    .catch(() => {});
}

// Adds a task. false when three are pinned already.
export function add(task) {
  const items = list();
  if (items.some((p) => p.taskId === task.id)) return true;
  if (items.length >= MAX) return false;
  save([...items, { taskId: task.id, title: task.title }]);
  return true;
}

export function remove(taskId) {
  save(list().filter((p) => p.taskId !== taskId));
}

export function clear() {
  save([]);
}

// Keeps them right after the tasks load: drops any that are gone or done (maybe on
// another device), follows renamed titles, and puts the notifications back if missing.
export function sync(tasks) {
  const items = list()
    .map((p) => ({ p, t: tasks.find((x) => x.id === p.taskId) }))
    .filter(({ t }) => t && !t.done && !t.dropped)
    .map(({ t }) => ({ taskId: t.id, title: t.title }));
  if (!items.length && !list().length) return;
  save(items);
}

// "Mark done" pressed in a notification while the app was closed: the task ids, once.
export async function donePressed() {
  const p = native();
  if (!p) return [];
  try {
    const r = await p.priorityStatus();
    if (Array.isArray(r.doneTasks) && r.doneTasks.length) return r.doneTasks;
    return r.action === 'done' && r.actionTask ? [r.actionTask] : [];
  } catch {
    return [];
  }
}

// ── one word for the island ──

// Words that say what to do rather than what it's about, and small words.
const SKIP = new Set(
  (
    'a an the and or but to of in on at for with from into onto by about my your our his her their this that these those it its ' +
    'me i we you he she they them us some any all more few each every no not so too very just also then than there here ' +
    'go goes going went get got getting buy bought make made do does doing done did take took have has had be is are was were ' +
    'am will would should must can could need needs want start finish finished complete completed continue try call text email ' +
    'send check pay read write see meet visit bring give put set clean wash fix plan prepare review study learn practice ' +
    'work working pick drop look find keep let help ask tell use open close up down out off over again ' +
    'today tonight tomorrow morning evening afternoon night now later soon week weekend daily before after till until ' +
    'monday tuesday wednesday thursday friday saturday sunday min mins minute minutes hour hours am pm'
  ).split(' ')
);

// "Go bazar and buy fruits" → "Fruits", "Complete HCI assignment" → "Assignment",
// "Call mom" → "Mom". The last word that names a thing; up to 12 letters.
export function keyword(title) {
  const words = String(title || '')
    .replace(/[^\p{L}\p{M}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^['-]+|['-]+$/g, ''))
    .filter(Boolean);
  const isTime = (w) => /^\d+([:.]\d+)?(am|pm|h|min|m)?$/i.test(w);
  const content = words.filter((w) => !SKIP.has(w.toLowerCase()) && !isTime(w));
  const pick = content[content.length - 1] || words.find((w) => !isTime(w)) || 'Priority';
  const w = pick.length > 12 ? pick.slice(0, 11) + '…' : pick;
  return /^[A-Z0-9]{2,}$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1);
}
