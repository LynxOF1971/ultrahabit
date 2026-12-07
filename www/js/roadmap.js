// Roadmaps: a big target split into steps, drawn as a winding road (app.js renderRoadmap).
// Saved on this phone, like the gym plan:
//   [{ id, title, created, steps: [{ id, title, date ('YYYY-MM-DD' or null), done, doneAt }] }]

const KEY = 'ultrahabit-roadmaps';
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function list() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(r) ? r : [];
  } catch {
    return [];
  }
}

function save(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

// Changes one roadmap and saves. fn gets the roadmap and may change it.
function update(id, fn) {
  const all = list();
  const r = all.find((x) => x.id === id);
  if (!r) return null;
  fn(r);
  r.touched = Date.now();
  save(all);
  return r;
}

export const get = (id) => list().find((x) => x.id === id) || null;

export function create(title) {
  const r = { id: newId(), title: title.trim().slice(0, 80), created: new Date().toISOString(), steps: [] };
  save([...list(), r]);
  return r;
}

export function remove(id) {
  save(list().filter((x) => x.id !== id));
}

export const addStep = (id, title, date) =>
  update(id, (r) => r.steps.push({ id: newId(), title: title.trim().slice(0, 100), date: date || null, done: false, doneAt: null }));

export const toggleStep = (id, stepId) =>
  update(id, (r) => {
    const s = r.steps.find((x) => x.id === stepId);
    if (s) {
      s.done = !s.done;
      s.doneAt = s.done ? new Date().toISOString() : null;
    }
  });

// Change a step's title or date.
export const editStep = (id, stepId, title, date) =>
  update(id, (r) => {
    const s = r.steps.find((x) => x.id === stepId);
    if (!s) return;
    if (title && title.trim()) s.title = title.trim().slice(0, 100);
    s.date = date || null;
  });

// Move a step to a new place (0 = first stop after Start).
export const moveStep = (id, stepId, to) =>
  update(id, (r) => {
    const from = r.steps.findIndex((x) => x.id === stepId);
    if (from < 0) return;
    const [s] = r.steps.splice(from, 1);
    r.steps.splice(Math.max(0, Math.min(r.steps.length, to)), 0, s);
  });

// Put the steps in this order of ids (from dragging).
export const reorder = (id, ids) =>
  update(id, (r) => {
    const byId = new Map(r.steps.map((x) => [x.id, x]));
    const sorted = ids.map((i) => byId.get(i)).filter(Boolean);
    if (sorted.length === r.steps.length) r.steps = sorted;
  });

// Opening a roadmap makes it the one the widget shows.
export const touch = (id) => update(id, () => {});

// The roadmap changed or opened most recently (for the widget).
export function latest() {
  const all = list();
  return all.reduce((best, r) => (!best || (r.touched || Date.parse(r.created) || 0) > (best.touched || Date.parse(best.created) || 0) ? r : best), null);
}

export const removeStep = (id, stepId) => update(id, (r) => (r.steps = r.steps.filter((x) => x.id !== stepId)));

// Where you are: the first step not done yet (steps.length when everything is done).
export const position = (r) => {
  const i = r.steps.findIndex((s) => !s.done);
  return i < 0 ? r.steps.length : i;
};

export const doneCount = (r) => r.steps.filter((s) => s.done).length;
