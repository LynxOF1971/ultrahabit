import { addDays, today } from './dates.js';

// Demo store: everything lives in this browser's localStorage.
// Good for trying the app before Supabase is set up. Not secure and not shared.
const KEY = 'dayline:demo:v1';

function load() {
  let db;
  try {
    db = JSON.parse(localStorage.getItem(KEY));
  } catch {
    db = null;
  }
  db = db || { users: [], tasks: [], session: null };
  db.habits = db.habits || [];
  db.habitLogs = db.habitLogs || [];
  return db;
}

function save(db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

async function hash(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

export function createLocalStore() {
  const publicUser = (u) => ({
    id: u.id,
    username: u.username,
    created_at: u.created_at,
    avatar_url: u.avatar_url || null,
  });

  function me(db) {
    const user = db.users.find((u) => u.id === db.session);
    if (!user) throw new Error('Not signed in.');
    return user;
  }

  function mine(db, id) {
    const user = me(db);
    const task = db.tasks.find((t) => t.id === id && t.user_id === user.id);
    if (!task) throw new Error('Task not found.');
    return task;
  }

  return {
    mode: 'demo',

    async currentUser() {
      const db = load();
      const user = db.users.find((u) => u.id === db.session);
      return user ? publicUser(user) : null;
    },

    async signUp(username, password) {
      const db = load();
      if (db.users.some((u) => u.username === username)) throw new Error('That username is taken.');
      const user = {
        id: uid(),
        username,
        pass: await hash(username + ':' + password),
        created_at: new Date().toISOString(),
      };
      db.users.push(user);
      db.session = user.id;
      save(db);
      return publicUser(user);
    },

    async signIn(username, password) {
      const db = load();
      const user = db.users.find((u) => u.username === username);
      if (!user || user.pass !== (await hash(username + ':' + password))) {
        throw new Error('Wrong username or password.');
      }
      db.session = user.id;
      save(db);
      return publicUser(user);
    },

    // Demo mode: same rule as online, the current password first. Only a hash is kept.
    async changePassword(current, next) {
      const db = load();
      const user = me(db);
      if (user.pass !== (await hash(user.username + ':' + current))) throw new Error('Your current password is wrong.');
      user.pass = await hash(user.username + ':' + next);
      save(db);
    },

    async signOut() {
      const db = load();
      db.session = null;
      save(db);
    },

    // dataUrl: a small JPEG made by the app. Returns the URL to show.
    async setAvatar(dataUrl) {
      const db = load();
      const user = me(db);
      user.avatar_url = dataUrl;
      save(db);
      return dataUrl;
    },

    async listTasks() {
      const db = load();
      const user = me(db);
      return db.tasks.filter((t) => t.user_id === user.id);
    },

    async addTask(title, due_date) {
      const db = load();
      const user = me(db);
      if (due_date < addDays(today(), -1)) throw new Error('Tasks cannot be added to past days.');
      const task = {
        id: uid(),
        user_id: user.id,
        title,
        due_date,
        done: false,
        done_at: null,
        dropped: false,
        moved_from: null,
        created_at: new Date().toISOString(),
      };
      db.tasks.push(task);
      save(db);
      return task;
    },

    async updateTask(id, patch) {
      const db = load();
      const task = mine(db, id);
      if (patch.done && !task.done && (patch.due_date || task.due_date) < today()) {
        throw new Error('Move a past task to today before finishing it.');
      }
      if ('done' in patch && patch.done !== task.done) {
        task.done_at = patch.done ? new Date().toISOString() : null;
      }
      Object.assign(task, patch);
      save(db);
      return { ...task };
    },

    async deleteTask(id) {
      const db = load();
      const task = mine(db, id);
      const fresh = Date.now() - new Date(task.created_at).getTime() < 15 * 60 * 1000;
      if (task.done || !(task.due_date > today() || fresh)) {
        throw new Error("This task can't be deleted any more.");
      }
      db.tasks = db.tasks.filter((t) => t.id !== id);
      save(db);
    },

    async listHabits() {
      const db = load();
      const user = me(db);
      return db.habits.filter((h) => h.user_id === user.id && !h.archived);
    },

    async addHabit({ name, target, unit }) {
      const db = load();
      const user = me(db);
      const habit = { id: uid(), user_id: user.id, name, target, unit, archived: false, created_at: new Date().toISOString() };
      db.habits.push(habit);
      save(db);
      return habit;
    },

    async archiveHabit(id) {
      const db = load();
      const user = me(db);
      const habit = db.habits.find((h) => h.id === id && h.user_id === user.id);
      if (!habit) throw new Error('Habit not found.');
      habit.archived = true;
      save(db);
    },

    async listHabitLogs(since) {
      const db = load();
      const user = me(db);
      return db.habitLogs
        .filter((l) => l.user_id === user.id && l.d >= since)
        .map(({ habit_id, d, value }) => ({ habit_id, d, value }));
    },

    async setHabitLog(habit_id, d, value) {
      const db = load();
      const user = me(db);
      if (!db.habits.some((h) => h.id === habit_id && h.user_id === user.id)) throw new Error('Habit not found.');
      const t = today();
      if (d < addDays(t, -1) || d > addDays(t, 1)) throw new Error('You can only log habits for today.');
      let log = db.habitLogs.find((l) => l.habit_id === habit_id && l.d === d);
      if (!log) {
        log = { habit_id, user_id: user.id, d, value: 0 };
        db.habitLogs.push(log);
      }
      log.value = value;
      save(db);
      return { habit_id, d, value };
    },

    async listProfiles() {
      return load().users.map(publicUser);
    },

    async dayCounts() {
      const db = load();
      const names = new Map(db.users.map((u) => [u.id, u.username]));
      const map = new Map();
      for (const t of db.tasks) {
        const key = t.user_id + '|' + t.due_date;
        const row = map.get(key) || { username: names.get(t.user_id), d: t.due_date, total: 0, done: 0 };
        row.total += 1;
        if (t.done) row.done += 1;
        map.set(key, row);
      }
      return [...map.values()];
    },
  };
}
