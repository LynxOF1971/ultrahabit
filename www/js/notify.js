// Pop-up reminders on Android (DayLine Ultra APK). Does nothing on the website or iPhone.
// Each one can be switched off in Settings (js/settings.js).
//
//   07:00         "Good morning" – invites you to write down today's tasks.
//   08:00–22:00   Every hour, one pending task pops up ("Complete HCI assignment").
//                 Tasks take turns in a shuffled order; after everyone has had a turn,
//                 the order is shuffled again.
//   23:01         Red alert: "4 tasks remaining · 59 min to go".
//   09:30 (+14:30, 19:30)  Optional quote, if turned on in Settings.
//
// Everything is planned on the phone (no server, works offline) for today and tomorrow,
// and re-planned whenever your tasks change, so finished tasks stop popping up.

import { DEFAULT_SETTINGS } from './settings.js';
import { QUOTES } from './quotes.js';
import { currentTheme } from './theme.js';

export const HOURS = { morning: 7, first: 8, last: 22, final: 23 };
export const QUOTE_TIMES = { off: [], once: [[9, 30]], three: [[9, 30], [14, 30], [19, 30]] };
const ID_BASE = 7000; // our notification ids are 7000–7999
const ID_MAX = 7999;

const CHANNELS = [
  {
    id: 'ultrahabit-notes',
    name: 'Note reminders',
    description: 'Reminders for your priority notes',
    importance: 5,
    visibility: 1,
    vibration: true,
  },
  {
    id: 'ultrahabit-namaz',
    name: 'Namaz',
    description: 'At each prayer time, and a gentle check if you have not prayed yet',
    importance: 5,
    visibility: 1,
    lights: true,
    lightColor: '#5EEAD4',
    vibration: true,
  },
  {
    id: 'ultrahabit-gym',
    name: 'Workout reminders',
    description: "Your gym plan's workout on training days",
    importance: 4,
    visibility: 1,
    vibration: true,
  },
  {
    id: 'dayline-reminders',
    name: 'Task reminders',
    description: 'Hourly reminders of pending tasks and the morning plan',
    importance: 4, // high: pops up on screen
    visibility: 1,
    vibration: true,
  },
  {
    id: 'dayline-quotes',
    name: 'Quotes',
    description: 'A short quote to keep you going',
    importance: 4,
    visibility: 1,
    vibration: false,
  },
  {
    id: 'dayline-deadline',
    name: 'End of day alert',
    description: 'How many tasks are left before midnight',
    importance: 5, // max
    visibility: 1,
    lights: true,
    lightColor: '#EF4444',
    vibration: true,
  },
];

function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function at(dayStr, hour, minute = 0) {
  const [y, m, d] = dayStr.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Pure planning step, so it can be tested without a phone.
// tasksByDay: { 'YYYY-MM-DD': [{ title, done }] } for today and tomorrow.
// workouts: { 'YYYY-MM-DD': { at: 'HH:MM', title, body } } from the gym plan (js/gym.js).
export function planReminders({ now, days, tasksByDay, workouts = {}, prayers = [], noteAlerts = [], settings = DEFAULT_SETTINGS, quotes = QUOTES, random = Math.random }) {
  const out = [];
  let id = ID_BASE;
  const add = (n) => {
    if (n.at > now && id < ID_MAX - 2) out.push({ id: id++, ...n });
  };
  // Namaz alerts have their own switch on the Namaz screen, so they come first and
  // don't depend on the task reminders being on.
  for (const p of prayers) {
    add({
      at: p.at,
      channelId: 'ultrahabit-namaz',
      title: p.title,
      body: p.body,
      namaz: true,
      extra: { kind: 'namaz', day: p.day, prayer: p.prayer },
    });
  }
  // Priority notes asked for these, so they don't depend on the task reminders either.
  for (const n of noteAlerts) add({ at: n.at, channelId: 'ultrahabit-notes', title: n.title, body: n.body, note: true, extra: n.extra });
  if (!settings.notifications) return out;

  for (const day of days) {
    const tasks = tasksByDay[day] || [];
    const pending = tasks.filter((t) => !t.done).map((t) => t.title);

    // Quotes: a different one each time, never the same twice in a day.
    let pool = [];
    for (const [h, m] of QUOTE_TIMES[settings.quotes] || []) {
      if (!pool.length) pool = shuffle(quotes, random);
      const q = pool.shift();
      add({
        at: at(day, h, m),
        channelId: 'dayline-quotes',
        title: 'Quote for you ✨',
        body: `“${q.text}” — ${q.author}`,
      });
    }

    const w = workouts[day];
    if (w) {
      const [h, m] = w.at.split(':').map(Number);
      add({ at: at(day, h, m), channelId: 'ultrahabit-gym', title: w.title, body: w.body });
    }

    if (settings.morning) add({
      at: at(day, HOURS.morning),
      channelId: 'dayline-reminders',
      title: 'Good morning ☀️',
      body: pending.length
        ? `You have ${plural(pending.length, 'task')} planned. Write down the rest of today's list.`
        : "Write down today's tasks. A fresh list is waiting.",
    });

    if (pending.length && settings.hourly) {
      let order = [];
      for (let h = HOURS.first; h <= HOURS.last; h++) {
        if (at(day, h) <= now) continue; // hours already gone don't use up a turn
        if (!order.length) order = shuffle(pending, random);
        add({
          at: at(day, h),
          channelId: 'dayline-reminders',
          title: `Pending · ${plural(pending.length, 'task')} left`,
          body: order.shift(),
        });
      }
    }

    if (pending.length && settings.night) {
      add({
        at: at(day, HOURS.final, 1),
        channelId: 'dayline-deadline',
        title: `${plural(pending.length, 'task')} remaining`,
        body: '59 min to go before they slip into Past (−5 pts each).',
        red: true,
      });
    }
  }
  return out;
}

// ───────── talking to Android ─────────

let plugin;
let ready = null;
let lastKey = '';

function getPlugin() {
  if (plugin !== undefined) return plugin;
  const C = window.Capacitor;
  plugin =
    C?.isNativePlatform?.() && C.getPlatform?.() === 'android'
      ? (C.registerPlugin ? C.registerPlugin('LocalNotifications') : C.Plugins?.LocalNotifications) || null
      : null;
  return plugin;
}

// Asks once for permission (Android 13+ shows a prompt) and sets up the two channels.
function setup(p) {
  if (!ready) {
    ready = (async () => {
      let perm = await p.checkPermissions();
      if (perm.display !== 'granted') perm = await p.requestPermissions();
      if (perm.display !== 'granted') return false;
      for (const ch of CHANNELS) await p.createChannel(ch).catch(() => {});
      await p
        .registerActionTypes({
          types: [
            { id: 'namaz', actions: [{ id: 'prayed', title: 'Prayed ✓' }, { id: 'snooze', title: 'In 10 min' }] },
            { id: 'note', actions: [{ id: 'done', title: 'Done ✓' }, { id: 'later', title: 'In 1 hour' }] },
          ],
        })
        .catch(() => {});
      return true;
    })().catch(() => false);
  }
  return ready;
}

async function cancelOurs(p) {
  const { notifications = [] } = await p.getPending();
  // (not the snoozes or the test notification, which sit at the top of the range)
  const ours = notifications.filter((n) => n.id >= ID_BASE && n.id < ID_MAX - 2).map((n) => ({ id: n.id }));
  if (ours.length) await p.cancel({ notifications: ours });
}

// signedIn false → remove all reminders (someone signed out).
export async function syncReminders({ signedIn, today, tomorrow, tasks, workouts = {}, prayers = [], noteAlerts = [], settings = DEFAULT_SETTINGS }) {
  const p = getPlugin();
  if (!p) return;

  const tasksByDay = {};
  for (const d of [today, tomorrow]) {
    tasksByDay[d] = (tasks || [])
      .filter((t) => t.due_date === d && !t.dropped)
      .map((t) => ({ title: t.title, done: !!t.done }));
  }
  const key = JSON.stringify({ signedIn, today, tasksByDay, workouts, prayers, noteAlerts, settings, color: currentTheme().hex });
  if (key === lastKey) return; // nothing changed since the last plan
  lastKey = key;

  try {
    if (!signedIn) return await cancelOurs(p);
    if (!(await setup(p))) return;
    const plan = planReminders({ now: new Date(), days: [today, tomorrow], tasksByDay, workouts, prayers, noteAlerts, settings });
    await cancelOurs(p);
    if (!plan.length) return;
    await p.schedule({
      notifications: plan.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        largeBody: n.body,
        channelId: n.channelId,
        smallIcon: 'ic_stat_dayline',
        iconColor: n.red ? '#EF4444' : n.namaz ? '#5EEAD4' : currentTheme().hex,
        schedule: { at: n.at, allowWhileIdle: true },
        ...(n.namaz ? { actionTypeId: 'namaz', extra: n.extra } : n.note ? { actionTypeId: 'note', extra: n.extra } : {}),
      })),
    });
  } catch {
    lastKey = ''; // try again next time
  }
}

// Buttons pressed on a notification (Namaz "Prayed ✓" / "In 10 min"). fn({ actionId, extra })
let actionHooked = false;
export function onNotificationAction(fn) {
  const p = getPlugin();
  if (!p || actionHooked) return;
  actionHooked = true;
  p.addListener('localNotificationActionPerformed', (e) => {
    try {
      fn({ actionId: e.actionId, extra: e.notification?.extra || {} });
    } catch {}
  });
}

// One more Namaz alert in a few minutes ("In 10 min").
export async function snoozeNamaz(title, body, extra, minutes = 10) {
  const p = getPlugin();
  if (!p || !(await setup(p))) return;
  await p
    .schedule({
      notifications: [
        {
          id: ID_MAX - 1,
          title,
          body,
          largeBody: body,
          channelId: 'ultrahabit-namaz',
          smallIcon: 'ic_stat_dayline',
          iconColor: '#5EEAD4',
          actionTypeId: 'namaz',
          extra,
          schedule: { at: new Date(Date.now() + minutes * 60000), allowWhileIdle: true },
        },
      ],
    })
    .catch(() => {});
}

// A priority note again in a while ("In 1 hour").
export async function snoozeNote(title, body, extra, minutes = 60) {
  const p = getPlugin();
  if (!p || !(await setup(p))) return;
  await p
    .schedule({
      notifications: [
        {
          id: ID_MAX - 2,
          title,
          body,
          largeBody: body,
          channelId: 'ultrahabit-notes',
          smallIcon: 'ic_stat_dayline',
          iconColor: currentTheme().hex,
          actionTypeId: 'note',
          extra,
          schedule: { at: new Date(Date.now() + minutes * 60000), allowWhileIdle: true },
        },
      ],
    })
    .catch(() => {});
}

// Removes a waiting Namaz alert (after "Prayed" in the app).
export async function cancelSnooze() {
  await getPlugin()?.cancel({ notifications: [{ id: ID_MAX - 1 }] }).catch(() => {});
}

// ───────── for the Settings page ─────────

// True inside the Android app, where reminders work.
export const notificationsAvailable = () => !!getPlugin();

// 'granted', 'denied', 'prompt' or 'unavailable'.
export async function notificationPermission() {
  const p = getPlugin();
  if (!p) return 'unavailable';
  try {
    return (await p.checkPermissions()).display;
  } catch {
    return 'unavailable';
  }
}

// Pops up a sample notification in 3 seconds, so people can see what they look like.
export async function sendTestNotification(kind = 'task') {
  const p = getPlugin();
  if (!p) return false;
  if (!(await setup(p))) return false;
  const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
  const n =
    kind === 'quote'
      ? { channelId: 'dayline-quotes', title: 'Quote for you ✨', body: `“${q.text}” — ${q.author}`, color: currentTheme().hex }
      : { channelId: 'dayline-reminders', title: 'Pending · test', body: 'This is how a task reminder looks', color: currentTheme().hex };
  await p.schedule({
    notifications: [
      {
        id: ID_MAX,
        title: n.title,
        body: n.body,
        largeBody: n.body,
        channelId: n.channelId,
        smallIcon: 'ic_stat_dayline',
        iconColor: n.color,
        schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true },
      },
    ],
  });
  return true;
}

// Asks for notification permission (and sets up the channels). Used by the task timer.
export async function ensureNotifications() {
  const p = getPlugin();
  return p ? setup(p) : false;
}
