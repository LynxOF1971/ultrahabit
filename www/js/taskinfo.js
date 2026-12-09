// Task descriptions: a few lines under a task, hidden until you tap the task.
//
// Kept in the database (tasks.details) when it has that column (supabase/schema.sql,
// added in 1.35.1). Until then, and when offline at first, they're kept on this phone and moved
// up to the database by themselves once the column exists (app.js moveDetailsUp).
const KEY = 'ultrahabit-task-details';

function local() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function saveLocal(map) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch {}
}

export const MAX = 2000;

// Does the database keep descriptions? (its rows have the column, or it's the demo store)
export const online = (store, tasks) => store?.mode === 'demo' || tasks.some((t) => 'details' in t);

export const detailsOf = (t) => (t.details ?? local()[t.id] ?? '').trim();

export function keepLocal(id, text) {
  const map = local();
  if (text.trim()) map[id] = text.trim();
  else delete map[id];
  saveLocal(map);
}

// Phone copies that can go to the database now: [{ id, details }]; forget() drops them after.
export function pendingUp(tasks) {
  const map = local();
  return tasks.filter((t) => map[t.id] && !t.details).map((t) => ({ id: t.id, details: map[t.id] }));
}

export function forget(id) {
  const map = local();
  delete map[id];
  saveLocal(map);
}
