// Online and offline at once.
// Wraps the Supabase store: every change is saved on this device first, so the
// app keeps working with no internet. Changes wait in an "outbox" and are sent
// to Supabase in order as soon as the device is back online. When there is
// nothing waiting, reads come fresh from Supabase and are kept as a copy here.
import * as D from './dates.js';

const LAST_USER = 'dayline-last-user';
const cacheKey = (uid) => `dayline-cache:${uid}`;
const outboxKey = (uid) => `dayline-outbox:${uid}`;

function readJSON(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: keep going in memory */
  }
}

// A failed request because there is no connection, as opposed to Supabase saying no.
function isOffline(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|timed? ?out|err_internet/i.test(
    String(err?.message || err)
  );
}

const newId = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

export function createOfflineStore(remote) {
  let uid = null;
  let cache = { user: null, tasks: [], habits: [], habitLogs: [], profiles: [], dayCounts: [] };
  let outbox = [];
  let flushing = null;
  const listeners = new Set();

  function open(user) {
    uid = user.id;
    cache = { ...cache, ...readJSON(cacheKey(uid), {}), user };
    outbox = readJSON(outboxKey(uid), []);
    writeJSON(LAST_USER, uid);
    save();
  }
  function save() {
    if (!uid) return;
    writeJSON(cacheKey(uid), cache);
    writeJSON(outboxKey(uid), outbox);
  }
  function emit(refused = 0) {
    for (const fn of listeners) fn({ pending: outbox.length, refused });
  }

  function queue(op) {
    outbox.push(op);
    save();
    emit();
    flush(); // try right away; fine if it fails
  }

  async function send(op) {
    switch (op.kind) {
      case 'addTask':
        return remote.addTask(op.title, op.due_date, op.id);
      case 'updateTask':
        return remote.updateTask(op.id, op.patch);
      case 'deleteTask':
        return remote.deleteTask(op.id);
      case 'addHabit':
        return remote.addHabit(op.habit);
      case 'archiveHabit':
        return remote.archiveHabit(op.id);
      case 'setHabitLog':
        return remote.setHabitLog(op.habit_id, op.d, op.value);
    }
  }

  // Sends waiting changes in order. Stops at the first connection problem.
  // A change Supabase refuses (for example a rule it enforces) is dropped,
  // and the next read replaces the local copy with what Supabase has.
  function flush() {
    if (flushing) return flushing;
    flushing = (async () => {
      let refused = 0;
      while (outbox.length) {
        try {
          await send(outbox[0]);
        } catch (err) {
          if (isOffline(err)) break;
          refused++;
        }
        outbox.shift();
        save();
      }
      flushing = null;
      emit(refused);
      return { pending: outbox.length, refused };
    })();
    return flushing;
  }

  // Fresh from Supabase when nothing is waiting to be sent, otherwise the local copy.
  async function read(key, fetch) {
    if (outbox.length) await flush();
    if (!outbox.length) {
      try {
        cache[key] = await fetch();
        save();
      } catch (err) {
        if (!isOffline(err)) throw err;
      }
    }
    // A copy, so the app's own list and this device's saved copy never share one array.
    return [...(cache[key] || [])];
  }

  function needOnline(what) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(`You're offline. Connect to the internet to ${what}.`);
    }
  }
  function wrapOffline(what) {
    return (err) => {
      if (isOffline(err)) throw new Error(`You're offline. Connect to the internet to ${what}.`);
      throw err;
    };
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => flush());
    setInterval(() => outbox.length && flush(), 30 * 1000);
  }

  return {
    mode: 'online',

    // Call fn({ pending, refused }) whenever the number of waiting changes moves.
    onSync(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    pending: () => outbox.length,
    flush,

    async currentUser() {
      try {
        const user = await remote.currentUser();
        if (user) open(user);
        return user;
      } catch (err) {
        if (!isOffline(err)) throw err;
        // No internet: reopen the last person who used the app on this device.
        const last = readJSON(LAST_USER, null);
        const saved = last && readJSON(cacheKey(last), null);
        if (!saved?.user) return null;
        open(saved.user);
        return saved.user;
      }
    },

    async signUp(username, password) {
      needOnline('create an account');
      const user = await remote.signUp(username, password).catch(wrapOffline('create an account'));
      open(user);
      return user;
    },

    async signIn(username, password) {
      needOnline('sign in');
      const user = await remote.signIn(username, password).catch(wrapOffline('sign in'));
      open(user);
      return user;
    },

    async changePassword(current, next) {
      needOnline('change your password');
      await remote.changePassword(current, next).catch(wrapOffline('change your password'));
    },

    async signOut() {
      await flush();
      try {
        await remote.signOut();
      } catch {
        /* offline: the session is still removed on this device */
      }
      try {
        localStorage.removeItem(LAST_USER);
      } catch {}
      uid = null;
    },

    async setAvatar(dataUrl) {
      needOnline('change your photo');
      const url = await remote.setAvatar(dataUrl).catch(wrapOffline('change your photo'));
      cache.user = { ...cache.user, avatar_url: url };
      save();
      return url;
    },

    // ── tasks ──
    listTasks: () => read('tasks', () => remote.listTasks()),

    async addTask(title, due_date) {
      const task = {
        id: newId(),
        user_id: uid,
        title,
        due_date,
        done: false,
        done_at: null,
        dropped: false,
        moved_from: null,
        created_at: new Date().toISOString(),
      };
      cache.tasks.push(task);
      queue({ kind: 'addTask', id: task.id, title, due_date });
      return task;
    },

    async updateTask(id, patch) {
      const old = cache.tasks.find((t) => t.id === id);
      if (!old) throw new Error('Task not found.');
      const next = { ...old, ...patch };
      if ('done' in patch && patch.done !== old.done) next.done_at = patch.done ? new Date().toISOString() : null;
      cache.tasks = cache.tasks.map((t) => (t.id === id ? next : t));
      queue({ kind: 'updateTask', id, patch });
      return next;
    },

    async deleteTask(id) {
      const t = cache.tasks.find((x) => x.id === id);
      if (!t) return;
      const fresh = Date.now() - new Date(t.created_at).getTime() < 15 * 60 * 1000;
      if (t.done || !(t.due_date > D.today() || fresh)) throw new Error("This task can't be deleted any more.");
      cache.tasks = cache.tasks.filter((x) => x.id !== id);
      // Never sent yet? Then just forget it instead of sending an add and a delete.
      const wasQueued = outbox.some((op) => op.kind === 'addTask' && op.id === id);
      if (wasQueued) {
        outbox = outbox.filter((op) => op.id !== id);
        save();
        emit();
      } else {
        queue({ kind: 'deleteTask', id });
      }
    },

    // ── habits ──
    listHabits: () => read('habits', () => remote.listHabits()),

    async addHabit({ name, target, unit }) {
      const habit = { id: newId(), user_id: uid, name, target, unit, archived: false, created_at: new Date().toISOString() };
      cache.habits.push(habit);
      queue({ kind: 'addHabit', habit: { id: habit.id, name, target, unit } });
      return habit;
    },

    async archiveHabit(id) {
      cache.habits = cache.habits.filter((h) => h.id !== id);
      queue({ kind: 'archiveHabit', id });
    },

    async listHabitLogs(since) {
      const logs = await read('habitLogs', () => remote.listHabitLogs(D.addDays(D.today(), -60)));
      return logs.filter((l) => l.d >= since);
    },

    async setHabitLog(habit_id, d, value) {
      const log = { habit_id, d, value };
      cache.habitLogs = cache.habitLogs.filter((l) => !(l.habit_id === habit_id && l.d === d)).concat(log);
      // Only the newest value for a habit and day needs sending.
      outbox = outbox.filter((op) => !(op.kind === 'setHabitLog' && op.habit_id === habit_id && op.d === d));
      queue({ kind: 'setHabitLog', habit_id, d, value });
      return log;
    },

    // ── everyone ──
    listProfiles: () => read('profiles', () => remote.listProfiles()),

    // Other people's counts come from the last time we were online.
    // Your own counts always come from the tasks on this device, so they're never behind.
    async dayCounts() {
      const rows = await read('dayCounts', () => remote.dayCounts());
      const me = cache.user?.username;
      if (!me) return rows;
      const mine = new Map();
      for (const t of cache.tasks) {
        const r = mine.get(t.due_date) || { username: me, d: t.due_date, total: 0, done: 0 };
        r.total++;
        if (t.done) r.done++;
        mine.set(t.due_date, r);
      }
      return rows.filter((r) => r.username !== me).concat([...mine.values()]);
    },
  };
}
