// Priority task: one task you pin until it's done.
//
// In the app it sits at the top of Today. On Android it's also an ongoing notification
// that comes back if swiped away, shown on the lock screen, and on Android 16+ a Live
// Update (status-bar chip, always-on display, the camera pill on ColorOS).
// See PriorityTask.java. It clears only when the task is done or deleted.
//
// Saved on this phone, like the theme: { taskId, title }
import { currentTheme } from './theme.js';

const KEY = 'ultrahabit-priority';

function native() {
  const C = window.Capacitor;
  if (!C?.isNativePlatform?.() || C.getPlatform?.() !== 'android') return null;
  return (C.registerPlugin ? C.registerPlugin('FocusTimer') : C.Plugins?.FocusTimer) || null;
}

export function current() {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null');
    return p && p.taskId ? p : null;
  } catch {
    return null;
  }
}

export const isPriority = (taskId) => current()?.taskId === taskId;

export function set(task) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ taskId: task.id, title: task.title }));
  } catch {}
  native()?.prioritySet({ taskId: task.id, title: task.title, color: currentTheme().hex }).catch(() => {});
}

export function clear() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
  native()?.prioritySet({}).catch(() => {});
}

// Keeps it right after the tasks load: drops it if the task is gone or done (maybe on
// another device), follows a renamed title, and puts the notification back if missing.
export function sync(tasks) {
  const p = current();
  if (!p) return;
  const t = tasks.find((x) => x.id === p.taskId);
  if (!t || t.done || t.dropped) return clear();
  set(t);
}

// "Mark done" pressed in the notification while the app was closed: the task id, once.
export async function donePressed() {
  const p = native();
  if (!p) return null;
  try {
    const r = await p.priorityStatus();
    return r.action === 'done' ? r.actionTask : null;
  } catch {
    return null;
  }
}
