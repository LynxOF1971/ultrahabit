import { createStore } from './store.js';
import { config } from './config.js';
import * as D from './dates.js';
import { RULES, summarize, countsFromTasks, scoreDays } from './scoring.js';
import { updateWidget, openedRoute } from './widget.js';
import { syncReminders, notificationsAvailable, notificationPermission, sendTestNotification, ensureNotifications, onNotificationAction, snoozeNamaz, snoozeNote, cancelSnooze } from './notify.js';
import * as timer from './timer.js';
import { THEMES, currentTheme, setTheme, applyTheme } from './theme.js';

applyTheme();
import { getSettings, saveSettings } from './settings.js';
import { randomQuote } from './quotes.js';
import * as motion from './motion.js';
import { morph } from './morph.js';
import { dailySeries, chartSvg, activeDays } from './chart.js';
import * as updater from './updater.js';
import { habitLook, habitIcon } from './habit-look.js';
import * as gym from './gym.js';
import * as pomo from './pomodoro.js';
import * as priority from './priority.js';
import * as roadmap from './roadmap.js';
import * as namaz from './namaz.js';
import * as notes from './notes.js';
import * as taskinfo from './taskinfo.js';
import { NEWS } from './whatsnew.js';
import { WEB_VERSION } from './version.js';
import * as reels from './reels.js';
import * as flip from './flipclock.js';
import * as vision from './vision.js';

let $view = document.getElementById('view'); // screens draw into a draft copy, see render()
const $nav = document.getElementById('nav');
const $banner = document.getElementById('banner');
const $toast = document.getElementById('toast');

const state = {
  store: null,
  user: null,
  tasks: [],
  habits: [],
  habitLogs: [], // last 35 days: [{ habit_id, d, value }]
  today: D.today(),
  rankPeriod: 'week',
  board: null, // { profiles, counts } for Profile and Rank
  authError: '',
  pendingPhoto: null, // data URL chosen on the Create account page
  busy: false,
};

// ───────────────────────── helpers ─────────────────────────

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const svg = (body, extra = '') =>
  `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

const icon = {
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  trophy: svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  flame: svg('<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-2 0-4-2-6-1 4-4 6-4 11 0 4 3 8 7 8z"/>', 'width="16" height="16"'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.4"'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 'width="15" height="15"'),
  back: svg('<path d="M15 18l-6-6 6-6"/>', 'width="18" height="18"'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 'width="16" height="16"'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 'width="18" height="18"'),
  undo: svg('<path d="M9 14l-5-5 5-5M4 9h11a5 5 0 0 1 0 10h-3"/>', 'width="16" height="16"'),
  habit: svg('<path d="M21 12a9 9 0 1 1-6.2-8.56"/><path d="M22 4L12 14l-3-3"/>'),
  minus: svg('<path d="M5 12h14"/>', 'stroke-width="2.4"'),
  plusSm: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.4"'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 'width="18" height="18"'),
  check: svg('<path d="M5 12l5 5L20 7"/>', 'width="18" height="18" stroke-width="2.6"'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 'width="20" height="20"'),
  bolt: svg('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', 'width="16" height="16"'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/>', 'width="26" height="26"'),
  history: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>', 'width="26" height="26"'),
  skip: svg('<path d="M6 5l9 7-9 7z"/><path d="M18 5v14"/>', 'width="20" height="20" stroke-width="2.4"'),
  timer: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5M12 2.5V5"/>', 'width="19" height="19"'),
  pause: svg('<path d="M9 6v12M15 6v12"/>', 'width="20" height="20" stroke-width="2.6"'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z"/>', 'width="20" height="20" stroke-width="2.2"'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 'width="18" height="18" stroke-width="2.4"'),
  vision: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="8" r="1.6"/>', 'width="20" height="20"'),
  road: svg('<path d="M4 21c4-4 0-8 4-11s8-2 8-7M14 21c2-3 6-4 6-8"/><circle cx="16" cy="3" r="1"/>', 'width="20" height="20"'),
  mosque: svg('<path d="M12 3c2.5 2 5 3.6 5 6.5V11H7V9.5C7 6.6 9.5 5 12 3zM5 11h14v10H5zM10 21v-4a2 2 0 0 1 4 0v4M3 21h18M12 3V1.5"/>', 'width="19" height="19"'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', 'width="20" height="20"'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 'width="18" height="18"'),
  pin: svg('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>', 'width="18" height="18"'),
  up: svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 'width="18" height="18"'),
  down: svg('<path d="M12 5v14M6 13l6 6 6-6"/>', 'width="18" height="18"'),
  pen: svg('<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>', 'width="15" height="15"'),
  lines: svg('<path d="M5 7h14M5 12h14M5 17h9"/>', 'width="14" height="14"'),
  note: svg('<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5"/>', 'width="20" height="20"'),
  checkbox: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12l2.5 2.5 4.5-5"/>', 'width="16" height="16"'),
  sparkle: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>', 'width="16" height="16"'),
  grip: svg('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>', 'width="18" height="18" stroke-width="3"'),
  flag: svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', 'width="18" height="18"'),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>', 'width="18" height="18"'),
};

const GYM_REST = 'gym-rest'; // task id of the rest timer between sets

const HABIT_PRESETS = [
  { name: 'Water', target: 8, unit: 'glasses' },
  { name: 'Gym', target: 1, unit: '' },
  { name: 'Study', target: 2, unit: 'hours' },
  { name: 'Sleep', target: 7, unit: 'hours' },
  { name: 'Read', target: 20, unit: 'pages' },
  { name: 'Walk', target: 30, unit: 'min' },
];

const AVATAR_COLORS = ['#0f766e', '#9a3412', '#15803d', '#5b21b6', '#334155', '#1d4ed8', '#9d174d', '#854d0e'];
function avatarColor(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
const initial = (name) => esc(name.charAt(0).toUpperCase());
// Only show photos from our own storage (or demo-mode data URLs).
const safePhoto = (url) =>
  typeof url === 'string' && (/^data:image\/(jpeg|png|webp);base64,/.test(url) || /^https:\/\//.test(url)) ? url : '';

const avatar = (name, url, extraClass = '') => {
  const photo = safePhoto(url);
  return photo
    ? `<img class="avatar ${extraClass}" src="${esc(photo)}" alt="" aria-hidden="true">`
    : `<div class="avatar ${extraClass}" aria-hidden="true" style="background:${avatarColor(name)}">${initial(name)}</div>`;
};

const photoOf = (username) =>
  username === state.user?.username
    ? state.user.avatar_url
    : state.board?.profiles.find((p) => p.username === username)?.avatar_url;

// Crop to a square and shrink, so photos stay small (about 20–40 KB).
function resizePhoto(file, size = 256) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please choose a photo (JPG or PNG).'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas
        .getContext('2d')
        .drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That photo couldn't be opened. Try a JPG or PNG."));
    };
    img.src = url;
  });
}

const signed = (n) => (n > 0 ? `+${n}` : String(n));
const nf = (n) => n.toLocaleString();
const createdDay = (t) => D.fmt(new Date(t.created_at));
const isFresh = (t) => Date.now() - new Date(t.created_at).getTime() < 15 * 60 * 1000;

let toastTimer;
function toast(message, bad = false) {
  $toast.textContent = message;
  $toast.classList.toggle('bad', bad);
  $toast.classList.remove('out');
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $toast.classList.add('out');
    toastTimer = setTimeout(() => ($toast.hidden = true), 260);
  }, 3200);
}

// Where is the app running? Decides which "get the app" hint to show.
const isNativeApp = () => Boolean(window.Capacitor?.isNativePlatform?.());
const isInstalled = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isAndroidBrowser = () => /Android/i.test(navigator.userAgent) && !isNativeApp();
const isIOSBrowser = () =>
  (/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) &&
  !isInstalled();

// The newest APK from updates.json, so the website's button names the exact file and version.
// Fetched once; the button shows the generic link until it arrives.
let apkInfo;
function newestApk() {
  if (apkInfo === undefined && config.UPDATES_URL) {
    apkInfo = null;
    fetch(`${config.UPDATES_URL}?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((u) => {
        if (u?.apk?.download?.startsWith(config.UPDATE_FILES) && u.apk.version) {
          apkInfo = u.apk;
          render();
        }
      })
      .catch(() => {});
  }
  return apkInfo || null;
}

function getAppHint() {
  if (isAndroidBrowser() && config.ANDROID_APK_URL) {
    const apk = newestApk();
    const file = apk ? `UltraHabit-${apk.version}.apk` : 'UltraHabit.apk';
    return `<a class="get-app glass" href="${esc(apk?.download || config.ANDROID_APK_URL)}" download="${esc(file)}">
      <img src="icons/icon-192.png" alt="" width="40" height="40">
      <span><b>Get the Android app${apk ? ` ${esc(apk.version)}` : ''}</b><small>Download ${esc(file)}, then open that file to install</small></span></a>`;
  }
  if (isIOSBrowser()) {
    return `<p class="get-app glass"><img src="icons/icon-192.png" alt="" width="40" height="40">
      <span><b>Add UltraHabit to your Home Screen</b><small>Tap Share, then Add to Home Screen</small></span></p>`;
  }
  return '';
}

function route() {
  const r = location.hash.replace('#', '');
  return ['today', 'past', 'future', 'habits', 'gym', 'roadmap', 'vision', 'namaz', 'notes', 'profile', 'rank', 'points', 'settings'].includes(r) ? r : 'today';
}

// ───────────────────────── derived data ─────────────────────────

function sections() {
  const t = state.today;
  const live = state.tasks.filter((x) => !x.dropped);
  const byCreated = (a, b) => (a.created_at < b.created_at ? -1 : 1);
  // Priority tasks never slip into Past: they stay in Today (carryPriority moves their date).
  const pinned = (x) => !x.done && priority.isPriority(x.id);
  const pinRank = (x) => (pinned(x) ? priority.rank(x.id) : 9);
  const today = live
    .filter((x) => x.due_date === t || (x.due_date < t && pinned(x)))
    .sort((a, b) => (a.done !== b.done ? (a.done ? 1 : -1) : pinRank(a) - pinRank(b) || byCreated(a, b)));
  const past = live
    .filter((x) => x.due_date < t && !x.done && !pinned(x))
    .sort((a, b) => (a.due_date === b.due_date ? byCreated(a, b) : a.due_date < b.due_date ? 1 : -1));
  const future = live
    .filter((x) => x.due_date > t)
    .sort((a, b) => (a.due_date === b.due_date ? byCreated(a, b) : a.due_date < b.due_date ? -1 : 1));
  return { today, past, future };
}

function periodStart(period) {
  if (period === 'week') return D.startOfWeek(state.today);
  if (period === 'month') return D.startOfMonth(state.today);
  return null;
}

function mySummary(since = D.startOfWeek(state.today)) {
  return summarize(countsFromTasks(state.tasks), state.today, since);
}

function leaderboard(period) {
  if (!state.board) return [];
  const since = periodStart(period);
  const byUser = new Map(state.board.profiles.map((p) => [p.username, []]));
  for (const row of state.board.counts) {
    if (!byUser.has(row.username)) byUser.set(row.username, []);
    byUser.get(row.username).push(row);
  }
  return [...byUser.entries()]
    .map(([username, rows]) => ({ username, ...summarize(rows, state.today, since) }))
    .sort((a, b) => b.points - a.points || b.done - a.done || a.username.localeCompare(b.username))
    .map((r, i) => ({ ...r, rank: i + 1 }));
}

async function loadBoard() {
  try {
    const [profiles, counts] = await Promise.all([state.store.listProfiles(), state.store.dayCounts()]);
    state.board = { profiles, counts };
  } catch (err) {
    toast(err.message, true);
  }
}

// ───────────────────────── views ─────────────────────────

// Frosted top bar: big title on the left, round buttons on the right.
function topbar(title) {
  const u = state.user;
  const streak = mySummary().streak;
  return `<header class="topbar">
    <h1 class="topbar-title">${esc(title)}</h1>
    <div class="topbar-actions">
      ${streak ? `<span class="round-chip" title="${streak}-day streak">${icon.flame}${streak}</span>` : ''}
      <a class="round-btn" href="#settings" aria-label="Settings">${icon.bell}</a>
      <a class="round-btn ring" href="#profile" aria-label="Profile">${avatar(u.username, u.avatar_url, 'sm')}</a>
    </div>
  </header>`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night';
}

// Top of Today, kept quiet: the date, what's left, points and one thin bar.
function todayHead(s, me, day) {
  const counted = state.tasks.filter((x) => x.due_date === state.today);
  const total = counted.length;
  const done = counted.filter((x) => x.done).length;
  const left = s.today.filter((x) => !x.done).length;
  const need = Math.max(0, Math.ceil(total * RULES.fullListRatio) - done);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const title = !total ? 'Fresh day' : !left ? 'All done' : `${left} left`;
  const sub = !total
    ? 'Write down what you want to finish today.'
    : !left
      ? `${done} of ${total} done. Plan tomorrow while you're on a roll.`
      : `${done} of ${total} done${need && need <= left ? ` · ${need} more for ×${RULES.fullListMultiplier}` : !need ? ' · bonus unlocked' : ''}`;
  return `<section class="today-head">
    <p class="caps">${esc(D.weekday(day))}, ${esc(D.longDate(day))}</p>
    <div class="th-row">
      <h2 class="th-count">${esc(title)}</h2>
      <span class="th-pts ${me.todayPoints < 0 ? 'neg' : ''}">${signed(me.todayPoints)} pts</span>
    </div>
    <div class="th-bar" role="progressbar" aria-label="Today's progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div class="bar-fill" data-bar="today" style="width:${pct}%"></div></div>
    <p class="th-sub">${esc(sub)}</p>
  </section>`;
}

// The person the grey line follows: the top of this week's rank (or #2 if that's you).
function rival() {
  const rows = leaderboard('week');
  const me = state.user.username;
  const r = rows[0]?.username === me ? rows[1] : rows[0];
  if (!r) return null;
  const counts = state.board.counts.filter((c) => c.username === r.username);
  return { username: r.username, rank: r.rank, counts };
}

// The last n finished days (up to yesterday) for you and the top member, plus today's
// points so far as a separate "live" value, so the curve doesn't dive every morning.
function graphSeries(n) {
  const raw = dailySeries(countsFromTasks(state.tasks), state.today, n + 1);
  const today = raw[raw.length - 1];
  const top = state.board ? rival() : null;
  return {
    mine: raw.slice(0, -1),
    live: today.done > 0 ? today.points : null,
    top,
    theirs: top ? dailySeries(top.counts, state.today, n + 1).slice(0, -1) : null,
  };
}

// Animated streak card: a flickering flame, the count rolling up, and the last 7 days
// lighting up one by one (a day counts when you finish ${RULES.streakMinDone}+ tasks).
function streakCard() {
  const streak = mySummary().streak;
  const days = new Map(scoreDays(countsFromTasks(state.tasks), state.today).map((x) => [x.d, x]));
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = D.addDays(state.today, -i);
    const x = days.get(d);
    const ok = x && x.done >= RULES.streakMinDone;
    const cls = ok ? 'on' : i === 0 ? 'now' : 'off';
    week.push(`<li class="${cls}" style="--k:${6 - i}"><span>${esc(D.weekdayShort(d).charAt(0))}</span><i>${ok ? icon.flame : ''}</i></li>`);
  }
  const doneToday = days.get(state.today)?.done || 0;
  const need = Math.max(0, RULES.streakMinDone - doneToday);
  const note = streak
    ? need
      ? `Finish ${need} more today to keep it going.`
      : `Today counts. See you tomorrow.`
    : `Finish ${RULES.streakMinDone} tasks in a day to start a streak.`;
  return `<section class="streak-card glass ${streak ? 'lit' : ''}" data-key="streak-card">
    <div class="streak-flame" aria-hidden="true">
      <span class="flame-glow"></span>
      <svg viewBox="0 0 24 24" width="54" height="54"><defs><linearGradient id="fl" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f97316"/><stop offset="0.55" stop-color="#f5b97a"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs>
        <path class="flame-outer" d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-2 0-4-2-6-1 4-4 6-4 11 0 4 3 8 7 8z" fill="url(#fl)"/>
        <path class="flame-inner" d="M12 21c2 0 3.5-1.5 3.5-3.6 0-2-1.4-3-2-4.6-.6 1-1.2 1.5-2.2 1.5 0-1 0-2-1-3-.6 2-2 3-2 5.6 0 2.4 1.7 4.1 3.7 4.1z" fill="#fff7d6"/>
      </svg>
    </div>
    <div class="streak-text">
      <p class="streak-count"><b class="streak-num" style="--to:${streak}">${streak}</b><span>day${streak === 1 ? '' : 's'} in a row</span></p>
      <p class="streak-note">${esc(note)}</p>
    </div>
    <ol class="streak-week" aria-label="Last 7 days">${week.join('')}</ol>
  </section>`;
}

// Your points per day vs the top-ranked member, as a glowing curve.
const CHART_RANGES = {
  week: { days: 7, label: 'Week', note: 'last 7 days' },
  month: { days: 30, label: 'Month', note: 'last 30 days' },
  year: { days: 364, label: 'Year', note: 'last 12 months, weekly average' },
};

// A year of days is too busy to read, so it becomes 52 weekly averages.
function weekly(series) {
  const out = [];
  for (let i = 0; i < series.length; i += 7) {
    const chunk = series.slice(i, i + 7);
    out.push({ points: Math.round(chunk.reduce((t, x) => t + x.points, 0) / chunk.length), done: chunk.reduce((t, x) => t + x.done, 0) });
  }
  return out;
}

function consistencyPanel(id) {
  const range = CHART_RANGES[state.chartRange] ? state.chartRange : 'week';
  const { days: n, note } = CHART_RANGES[range];
  const { mine, live, top, theirs } = graphSeries(n);
  const sum = (a) => a.reduce((t, x) => t + x.points, 0);
  const active = activeDays(mine);
  const year = range === 'year';
  const plotMine = year ? weekly(mine) : mine;
  const plotTop = theirs && (year ? weekly(theirs) : theirs);
  const seg = Object.entries(CHART_RANGES)
    .map(([key, r]) => `<button type="button" data-act="chart-range" data-range="${key}" aria-pressed="${range === key}">${r.label}</button>`)
    .join('');
  return `<section class="panel glass chart-panel" data-key="chart-${id}">
    <div class="panel-head"><h2>Consistency</h2><span>Points per day · ${note}</span></div>
    <div class="chart-stats">
      <div><b>${active}<small>/${n}</small></b><span>active days</span></div>
      <div><b>${nf(Math.round(sum(mine) / n))}</b><span>avg pts a day</span></div>
      ${theirs ? `<div><b class="muted">${nf(Math.round(sum(theirs) / n))}</b><span>@${esc(top.username)}</span></div>` : ''}
    </div>
    <div class="chart-box" data-key="chart-${id}-${range}">${chartSvg({
      mine: plotMine.map((x) => x.points),
      top: plotTop && plotTop.map((x) => x.points),
      live: year ? null : live,
      id: `${id}-${range}`,
    })}</div>
    <div class="chart-legend">
      <span><i class="lg-you"></i>You · ${nf(sum(mine))} pts</span>
      ${live != null && !year ? `<span><i class="lg-live"></i>Today so far · ${nf(live)}</span>` : ''}
      ${theirs ? `<span><i class="lg-top"></i>@${esc(top.username)} ${top.rank === 1 ? '(top)' : `(#${top.rank})`} · ${nf(sum(theirs))}</span>` : `<span class="muted">The top member shows here once others join</span>`}
    </div>
    <div class="seg seg-flush seg-small" data-pill="range-${id}" role="group" aria-label="Time range">${seg}</div>
  </section>`;
}

// Big rounded shortcut tiles.
function tabs(active, s) {
  const tab = (id, label, n, cls) =>
    `<a class="tab" href="#${id}" ${active === id ? 'aria-current="page"' : ''}>${label} <span class="count ${cls}">${n}</span></a>`;
  return `<nav class="tabs" data-pill="sections" aria-label="Sections">
    ${tab('past', 'Past', s.past.length, 'past')}
    ${tab('today', 'Today', s.today.length, 'today')}
    ${tab('future', 'Future', s.future.length, 'future')}
  </nav>`;
}

function renderNav(r) {
  const active = ['today', 'past', 'future'].includes(r) ? 'tasks' : ['points', 'settings'].includes(r) ? 'profile' : r === 'gym' || r === 'roadmap' || r === 'vision' || r === 'namaz' ? 'habits' : r;
  const link = (id, href, label, ic) =>
    `<a href="${href}" ${active === id ? 'aria-current="page"' : ''} aria-label="${label}">${ic}<span class="lbl">${label}</span></a>`;
  const u = state.user;
  // On a computer the bar is a sidebar: the logo on top and you at the bottom (CSS hides
  // both on phones).
  morph($nav, `<a class="nav-brand" href="#today" aria-label="UltraHabit"><img src="icons/icon-192.png" alt="" width="36" height="36"><b>UltraHabit</b></a>
  <div class="tabbar-inner" data-pill="nav">
    ${link('tasks', '#today', 'Tasks', icon.list)}
    ${link('habits', '#habits', 'Habits', icon.habit)}
    ${link('notes', '#notes', 'Notes', icon.note)}
    ${link('rank', '#rank', 'Rank', icon.trophy)}
    ${link('profile', '#profile', 'Profile', icon.user)}
  </div>
  <a class="nav-me" href="#settings" aria-label="Settings">${avatar(u.username, u.avatar_url, 'sm')}<span><b>${esc(u.username)}</b><small>${mySummary().points} pts this week</small></span>${icon.bell}</a>`);
}

// Rename a task and write its description.
function taskEditSheet(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  document.getElementById('task-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.id = 'task-sheet';
  sheet.className = 'sheet-backdrop';
  sheet.innerHTML = `
    <form class="sheet glass rm-sheet task-sheet" role="dialog" aria-modal="true" aria-labelledby="task-sheet-title" autocomplete="off">
      <p class="caps" id="task-sheet-title">Edit task</p>
      <label class="field-label" for="task-edit-title">Name</label>
      <input id="task-edit-title" name="title" class="input" maxlength="200" required value="${esc(t.title)}">
      <label class="field-label" for="task-edit-info">Description</label>
      <textarea id="task-edit-info" name="info" class="input task-info-input" rows="5" maxlength="${taskinfo.MAX}" placeholder="Details, links, steps… Shows when you tap the task.">${esc(taskinfo.detailsOf(t))}</textarea>
      <div class="sheet-actions">
        <button type="button" class="btn secondary" data-cancel>Cancel</button>
        <button class="btn primary">Save</button>
      </div>
    </form>`;
  document.body.appendChild(sheet);
  const form = sheet.querySelector('form');
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  sheet.addEventListener('click', (e) => (e.target === sheet || e.target.closest('[data-cancel]')) && close());
  setTimeout(() => form.info.focus(), 300);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = form.title.value.trim().replace(/\s+/g, ' ');
    const info = form.info.value.replace(/\s+$/, '');
    if (!title) return;
    close();
    run(async () => {
      const patch = {};
      if (title !== t.title) patch.title = title;
      if (info.trim() !== taskinfo.detailsOf(t)) {
        if (taskinfo.online(state.store, state.tasks)) {
          patch.details = info.trim() || null;
          taskinfo.forget(t.id);
        } else taskinfo.keepLocal(t.id, info);
      }
      if (Object.keys(patch).length) replaceTask(await state.store.updateTask(t.id, patch));
      if (patch.title) priority.sync(state.tasks); // the notification and island follow the new name
      state.openTask = t.id;
      toast(patch.title ? 'Task renamed.' : 'Saved.');
    });
  });
}

// Under an opened task: its description, and Edit (name and description).
function taskMore(t, info, origin = '') {
  const pinned = !t.done && priority.isPriority(t.id);
  const canTime = !t.done && t.due_date === state.today && timer.current()?.taskId !== t.id;
  return `<div class="task-more">
    ${info ? `<p class="task-desc">${esc(info)}</p>` : ''}
    ${origin ? `<p class="task-origin">${esc(origin)}</p>` : ''}
    <div class="task-actions">
      <button type="button" class="ta-btn" data-act="task-edit" data-id="${esc(t.id)}">${icon.pen}${info ? 'Edit' : 'Describe'}</button>
      ${canTime ? `<button type="button" class="ta-btn" data-act="timer-open" data-id="${esc(t.id)}">${icon.timer}Timer</button>` : ''}
      ${t.done ? '' : `<button type="button" class="ta-btn ${pinned ? 'on' : ''}" data-act="priority" data-id="${esc(t.id)}" aria-pressed="${pinned}">${icon.flag}${pinned ? 'Unflag' : 'Priority'}</button>`}
      <button type="button" class="ta-btn danger" data-act="delete" data-id="${esc(t.id)}" aria-label="Delete ${esc(t.title)}">${icon.trash}</button>
    </div>
  </div>`;
}

function taskItem(t) {
  // Where it came from: shown only when the task is opened.
  let origin = '';
  if (t.moved_from && t.moved_from > t.due_date) origin = `Finished early · was due ${D.shortDate(t.moved_from)}`;
  else if (t.moved_from) origin = `${priority.isPriority(t.id) ? 'Kept' : 'Brought back'} from ${D.shortDate(t.moved_from)}`;
  else if (createdDay(t) < t.due_date) origin = `From Future · set on ${D.shortDate(createdDay(t))}`;
  const timed = timer.current()?.taskId === t.id;
  const pinned = !t.done && priority.isPriority(t.id);
  const open = state.openTask === t.id;
  const info = taskinfo.detailsOf(t);
  const prio = pinned
    ? `<span class="task-prio">${icon.flag}${priority.list().length > 1 ? `${priority.rank(t.id) + 1} · ` : ''}${esc(priority.keyword(t.title))}</span>`
    : '';
  const timerChip = timed
    ? `<button class="timer-chip ${timer.isPaused() ? 'paused' : timer.isUrgent() ? 'urgent' : ''}" data-act="timer-island" data-timer-chip aria-label="Timer for ${esc(t.title)}">${icon.timer}<span>${timer.format(timer.remaining())}</span></button>`
    : '';
  return `<li class="task ${t.done ? 'is-done' : ''} ${timed ? 'is-timed' : ''} ${pinned ? 'is-priority' : ''} ${open ? 'is-open' : ''}" data-key="task-${esc(t.id)}">
    <div class="task-main">
      <label class="task-check"><input type="checkbox" data-act="toggle" data-id="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Done: ${esc(t.title)}"></label>
      <button type="button" class="task-text" data-act="task-open" data-id="${esc(t.id)}" aria-expanded="${open}"><span class="task-title"><span class="strike">${esc(t.title)}</span>${info ? `<span class="has-info" title="Has a description">${icon.lines}</span>` : ''}</span>${prio}</button>
    </div>
    ${timerChip}
    ${open ? taskMore(t, info, origin) : ''}
  </li>`;
}

function renderToday() {
  const s = sections();
  const t = state.today;
  const done = s.today.filter((x) => x.done).length;
  const pct = s.today.length ? Math.round((done / s.today.length) * 100) : 0;
  const me = mySummary();

  $view.innerHTML = `
    ${topbar('Tasks')}
    ${tabs('today', s)}
    <div data-key="progress-today">${todayHead(s, me, t)}</div>
    <form class="add-row add-min" data-form="add-today" autocomplete="off">
      <label for="newtask" class="sr-only">New task for today</label>
      <input id="newtask" name="title" class="input" placeholder="Add a task for today" maxlength="200" required>
      <button class="btn-icon primary" aria-label="Add task">${icon.plus}</button>
    </form>
    ${
      s.today.length
        ? `<ul class="list list-min">${s.today.map(taskItem).join('')}</ul>`
        : `<p class="empty">A fresh day. Add what you want to get done, or plan ahead in Future.</p>`
    }
    <p class="hint">${icon.clock} Anything unchecked moves to Past at midnight.</p>
    ${deskSide(s, me, done, pct)}
  `;
}

// Desktop only (CSS shows it from 1200px wide): a panel beside Today with the day's
// progress, the Pomodoro, today's habits and the next prayer.
function deskSide(s, me, done, pct) {
  const habits = state.habits
    .map((h) => {
      const v = habitValue(h.id, state.today);
      const ok = v >= h.target;
      const counted = h.target > 1 || h.unit;
      const btn = counted
        ? `<button class="h-act" data-act="habit-step" data-id="${esc(h.id)}" data-delta="1" aria-label="One more ${esc(h.name)}">${icon.plusSm}</button>`
        : `<button class="h-act ${ok ? 'on' : ''}" data-act="habit-toggle" data-id="${esc(h.id)}" aria-pressed="${ok}" aria-label="${ok ? 'Undo' : 'Mark done'}: ${esc(h.name)}">${icon.check}</button>`;
      return `<li class="ds-habit ${ok ? 'ok' : ''}"><span>${esc(h.name)}</span><small>${counted ? `${v}/${h.target}${h.unit ? ` ${esc(h.unit)}` : ''}` : ok ? 'Done' : ''}</small>${btn}</li>`;
    })
    .join('');
  return `<aside class="desk-side" data-key="desk-side" aria-label="Today at a glance">
    <section class="panel glass ds-progress">
      <div class="panel-head"><h2>Today</h2><span class="ds-pts">${me.points} pts this week</span></div>
      <p class="ds-big"><b>${done}</b>/${s.today.length}<small>${s.today.length ? `${pct}% done` : 'no tasks yet'}</small></p>
      <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
      <p class="ds-note">${me.streak ? `${icon.flame} ${me.streak}-day streak` : 'Finish 3 tasks to start a streak.'}</p>
    </section>
    ${focusCard()}
    <section class="panel glass ds-habits">
      <div class="panel-head"><h2>Habits</h2><a href="#habits">All</a></div>
      ${habits ? `<ul>${habits}</ul>` : `<p class="ds-note">No habits yet. <a href="#habits">Add one</a>.</p>`}
    </section>
    ${namazCard()}
  </aside>`;
}

function renderPast() {
  const s = sections();
  const groups = new Map();
  for (const t of s.past) {
    if (!groups.has(t.due_date)) groups.set(t.due_date, []);
    groups.get(t.due_date).push(t);
  }

  const card = (t) => `<div class="card glass" data-key="task-${esc(t.id)}">
    <span class="card-title">${esc(t.title)}</span>
    <div class="btn-row">
      <button class="btn primary" data-act="move" data-id="${esc(t.id)}">${icon.undo}Move to today</button>
      <button class="btn secondary" data-act="delete" data-id="${esc(t.id)}" aria-label="Delete ${esc(t.title)}">${icon.trash}Delete</button>
    </div>
  </div>`;

  $view.innerHTML = `
    ${topbar('Tasks')}
    ${tabs('past', s)}
    <p class="lede" style="margin: 18px var(--gutter) 0">Tasks you didn't finish on their day land here. Bring one back to today, or delete it.</p>
    ${
      groups.size
        ? [...groups.entries()]
            .map(
              ([d, items]) => `<section class="group">
          <h2 class="group-title">${esc(D.relativeLabel(d, state.today))}</h2>
          ${items.map(card).join('')}
        </section>`
            )
            .join('')
        : `<p class="empty">Nothing left behind. Nice.</p>`
    }
  `;
}

function renderFuture() {
  const s = sections();
  const tomorrow = D.addDays(state.today, 1);
  const groups = new Map();
  for (const t of s.future) {
    if (!groups.has(t.due_date)) groups.set(t.due_date, []);
    groups.get(t.due_date).push(t);
  }

  $view.innerHTML = `
    ${topbar('Tasks')}
    ${tabs('future', s)}
    <form class="plan glass" data-form="add-future" autocomplete="off">
      <label class="field-label" for="ftask">Plan a task</label>
      <input id="ftask" name="title" class="input" placeholder="What needs doing?" maxlength="200" required>
      <div class="plan-row">
        <label for="fdate" class="sr-only">Date</label>
        <input id="fdate" name="date" type="date" class="input" min="${tomorrow}" value="${tomorrow}" required>
        <button class="btn primary">Schedule</button>
      </div>
      <p class="small">It shows up in Today on that date by itself. Done early? Tick it off below and it counts for today.</p>
    </form>
    ${
      groups.size
        ? `<div class="days">${[...groups.entries()]
            .map(
              ([d, items]) => `<section class="day" aria-label="${esc(D.longDate(d))}">
          <div class="date-col"><div class="dow">${esc(D.weekdayShort(d))}</div><div class="num">${D.dayNum(d)}</div></div>
          <ul class="day-items">${items
            .map(
              (t) => `<li class="day-item ${state.openTask === t.id ? 'is-open' : ''}" data-key="task-${esc(t.id)}"><div class="task-main">
                <label class="task-check"><input type="checkbox" data-act="toggle" data-id="${esc(t.id)}" aria-label="Finish ${esc(t.title)} early"></label>
                <button type="button" class="task-text" data-act="task-open" data-id="${esc(t.id)}" aria-expanded="${state.openTask === t.id}"><span class="task-title">${esc(t.title)}${taskinfo.detailsOf(t) ? `<span class="has-info">${icon.lines}</span>` : ''}</span>${
                  priority.isPriority(t.id) ? `<span class="task-prio">${icon.flag}${esc(priority.keyword(t.title))}</span>` : ''
                }</button></div>
              ${state.openTask === t.id ? taskMore(t, taskinfo.detailsOf(t)) : ''}</li>`
            )
            .join('')}</ul>
        </section>`
            )
            .join('')}</div>`
        : `<p class="empty">Nothing planned yet. Give a task a date and it will wait here.</p>`
    }
  `;
}

// ── Habits ──

function habitValue(habitId, d) {
  const log = state.habitLogs.find((l) => l.habit_id === habitId && l.d === d);
  return log ? log.value : 0;
}

function habitStreak(h) {
  let d = state.today;
  if (habitValue(h.id, d) < h.target) d = D.addDays(d, -1); // today isn't over yet
  let n = 0;
  while (habitValue(h.id, d) >= h.target) {
    n += 1;
    d = D.addDays(d, -1);
  }
  return n;
}

// One line per habit: coloured icon with a progress ring, name, today's count, and one
// button (+1, or tick). Tap the row to open its week, the −/+ controls and Remove.
function habitCard(h) {
  const v = habitValue(h.id, state.today);
  const done = v >= h.target;
  const pct = Math.min(100, Math.round((v / h.target) * 100));
  const streak = habitStreak(h);
  const unit = h.unit ? ` ${esc(h.unit)}` : '';
  const counted = h.target > 1 || h.unit;
  const look = habitLook(h.name);
  const open = state.openHabit === h.id;
  const C = 2 * Math.PI * 20;

  const status = counted ? `<b class="h-count">${v}</b>/${h.target}${unit}` : done ? 'Done today' : 'Once a day';
  const action = counted
    ? `<button class="h-act" data-act="habit-step" data-id="${esc(h.id)}" data-delta="1" aria-label="One more ${esc(h.name)}">${icon.plusSm}</button>`
    : `<button class="h-act ${done ? 'on' : ''}" data-act="habit-toggle" data-id="${esc(h.id)}" aria-pressed="${done}" aria-label="${done ? 'Undo' : 'Mark done'}: ${esc(h.name)}">${icon.check}</button>`;

  let more = '';
  if (open) {
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const d = D.addDays(state.today, -i);
      const val = habitValue(h.id, d);
      const cls = val >= h.target ? 'full' : val > 0 ? 'part' : '';
      week.push(`<span class="dot ${cls} ${i === 0 ? 'today' : ''}" title="${esc(D.shortDate(d))}: ${val}/${h.target}"><small>${esc(D.weekdayShort(d).charAt(0))}</small></span>`);
    }
    more = `<div class="h-more">
      <div class="week" aria-label="Last 7 days">${week.join('')}</div>
      <div class="h-more-row">
        ${
          counted
            ? `<div class="stepper">
                <button class="step" data-act="habit-step" data-id="${esc(h.id)}" data-delta="-1" aria-label="One less ${esc(h.name)}" ${v === 0 ? 'disabled' : ''}>${icon.minus}</button>
                <span class="step-val"><b>${v}</b> / ${h.target}${unit}</span>
                <button class="step plus" data-act="habit-step" data-id="${esc(h.id)}" data-delta="1" aria-label="One more ${esc(h.name)}">${icon.plusSm}</button>
              </div>`
            : `<span class="h-note">${counted ? '' : `Goal: once a day`}</span>`
        }
        <button class="btn-ghost-icon" data-act="habit-remove" data-id="${esc(h.id)}" aria-label="Remove ${esc(h.name)}">${icon.trash}</button>
      </div>
    </div>`;
  }

  return `<li class="habit-row glass ${done ? 'is-done' : ''} ${open ? 'open' : ''}" data-key="habit-${esc(h.id)}" style="--hc:${look.color}">
    <div class="h-line">
      <button class="h-open" data-act="habit-open" data-id="${esc(h.id)}" aria-expanded="${open}">
        <span class="h-icon">
          <svg class="h-ring" viewBox="0 0 44 44" aria-hidden="true"><circle class="t" cx="22" cy="22" r="20"/><circle class="f" cx="22" cy="22" r="20" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}"/></svg>
          ${habitIcon(h.name, 19)}
        </span>
        <span class="h-text"><b>${esc(h.name)}</b><small>${status}${streak ? `<span class="h-streak">${icon.flame}${streak}</span>` : ''}</small></span>
      </button>
      ${action}
    </div>
    ${more}
  </li>`;
}

// The running timer as a small chip; tap it for the controls.
const timerChip = () =>
  `<button class="timer-chip ${timer.isPaused() ? 'paused' : timer.isUrgent() ? 'urgent' : ''}" data-act="timer-island" data-timer-chip aria-label="Timer controls">${icon.timer}<span>${timer.format(timer.remaining())}</span></button>`;

// Pomodoro card on the Habits screen: a live ring, the round dots and big controls.
const POMO_R = 52, POMO_C = 2 * Math.PI * POMO_R;
function focusCard() {
  const s = pomo.state();
  const active = pomo.isActive();
  const t = timer.current();
  const rounds = pomo.focusedToday(state.today);
  const phase = active ? s?.phase || 'focus' : 'focus';
  const round = active ? s?.round || 1 : 1;
  const lit = active ? (phase === 'focus' && !t.finished ? round - 1 : round) : 0;
  const dots = Array.from({ length: pomo.ROUNDS }, (_, i) => `<i class="${i < lit ? 'on' : ''} ${active && i === round - 1 && phase === 'focus' ? 'now' : ''}"></i>`).join('');
  const onBreak = active && phase !== 'focus';
  const paused = active && timer.isPaused();
  const ended = active && t.finished;
  const left = active ? timer.remaining() : pomo.LENGTHS.focus * 60000;
  const label = !active ? 'Ready' : ended ? (phase === 'focus' ? 'Focus done' : 'Break over') : paused ? 'Paused' : phase === 'focus' ? `Focus ${round}/${pomo.ROUNDS}` : phase === 'long' ? 'Long break' : 'Break';
  const ring = `<div class="pomo-ring ${onBreak ? 'break' : ''} ${paused ? 'paused' : ''}" data-pomo-ring>
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="${POMO_R}"/>
        <circle class="fill" cx="60" cy="60" r="${POMO_R}" stroke-dasharray="${POMO_C.toFixed(1)}" stroke-dashoffset="${(POMO_C * (1 - (active ? timer.progress() : 0))).toFixed(1)}"/></svg>
      <span class="pomo-time" role="timer">${timer.format(left)}</span>
      <span class="pomo-label">${label}</span>
    </div>`;
  return `<section class="tool glass pomo ${active ? 'is-on' : ''}" style="--hc:${onBreak ? '#5eead4' : '#b9a4ff'}">
    <div class="tool-head">
      <span class="h-icon solid">${habitIcon('study', 19)}</span>
      <span class="h-text"><b>Pomodoro focus</b><small>${active ? esc(s?.subject || 'Study') : `${pomo.LENGTHS.focus} min focus · ${pomo.LENGTHS.short} min break · ${pomo.ROUNDS} rounds`}</small></span>
      <span class="pomo-dots" title="${rounds} focus rounds today">${dots}</span>
    </div>
    ${
      active
        ? `<div class="pomo-body">${ring}
            <div class="pomo-ctrls">
              ${
                ended
                  ? `<button class="btn primary" data-act="pomo-next">${icon.play}${phase === 'focus' ? 'Start break' : 'Start focus'}</button>`
                  : `<button class="btn primary" data-act="${paused ? 'pomo-resume' : 'pomo-pause'}">${paused ? `${icon.play}Resume` : `${icon.pause}Pause`}</button>
                     <button class="btn secondary" data-act="pomo-next">${icon.skip}${onBreak ? 'Skip break' : 'Skip'}</button>`
              }
              <button class="btn secondary" data-act="pomo-end">${icon.close}End</button>
              <button class="btn secondary" data-act="pomo-flip">${icon.timer}Flip clock</button>
            </div>
          </div>
          <p class="tool-foot">${onBreak ? 'Stand up, stretch, drink some water.' : 'Phone away. Pause, skip or stop from the notification, lock screen or widget too.'}</p>`
        : `<form class="pomo-start" data-form="pomo-start" autocomplete="off">
            <input class="input" name="subject" placeholder="What are you studying?" maxlength="40" value="${esc(s?.subject || '')}">
            <button class="btn primary">${icon.play}Start</button>
          </form>
          ${rounds ? `<p class="tool-foot">${rounds} focus round${rounds === 1 ? '' : 's'} today. Nice.</p>` : ''}`
    }
  </section>`;
}

// Gym card on the Habits screen: today's workout, or "set up a plan".
function gymCard() {
  const plan = gym.loadPlan();
  const w = plan && gym.workoutFor(plan, state.today);
  const done = plan?.done[state.today];
  const sub = !plan
    ? 'Pick a goal and get a weekly routine with a guide for every exercise.'
    : w
      ? `${done ? 'Done today · ' : ''}${esc(w.name)} · ${esc(w.focus)} · ~${gym.minutes(w)} min`
      : 'Rest day. Let your muscles grow.';
  return `<a class="tool glass tool-link" href="#gym" style="--hc:#ff9ed2">
    <div class="tool-head">
      <span class="h-icon solid">${habitIcon('gym', 19)}</span>
      <span class="h-text"><b>${plan ? `Gym · ${esc(gym.GOALS[plan.goal].name)}` : 'Gym plan'}</b><small>${sub}</small></span>
      <span class="tool-go">${plan ? (done ? icon.check : 'Open') : 'Set up'}</span>
    </div>
  </a>`;
}

function renderHabits() {
  const t = state.today;
  const doneCount = state.habits.filter((h) => habitValue(h.id, t) >= h.target).length;
  const pct = state.habits.length ? Math.round((doneCount / state.habits.length) * 100) : 0;
  const have = new Set(state.habits.map((h) => h.name.toLowerCase()));
  const presets = HABIT_PRESETS.filter((p) => !have.has(p.name.toLowerCase()));

  $view.innerHTML = `
    ${topbar('Habits')}
    ${
      state.habits.length
        ? `<div class="progress habits-progress">
            <div class="progress-row"><span class="strong">${doneCount} of ${state.habits.length} done today</span><span class="pts">${pct}%</span></div>
            <div class="bar"><div class="bar-fill" style="width:${pct}%"></div></div>
          </div>
          <ul class="list habit-list">${state.habits.map(habitCard).join('')}</ul>`
        : `<p class="empty">Track the small things you want to do every day, like water, gym, study or sleep. Pick one below or add your own.</p>`
    }
    ${
      presets.length
        ? `<div class="chips habit-chips">${presets
            .map((p) => {
              const look = habitLook(p.name);
              return `<button class="chip-btn" data-act="habit-preset" data-name="${esc(p.name)}" data-target="${p.target}" data-unit="${esc(p.unit)}" style="--hc:${look.color}">
                <span class="chip-ic">${habitIcon(p.name, 15)}</span>${esc(p.name)}</button>`;
            })
            .join('')}</div>`
        : ''
    }
    <details class="plan glass add-habit" ${state.habits.length ? '' : 'open'}>
      <summary>${icon.plusSm}New habit</summary>
      <form data-form="add-habit" autocomplete="off">
        <input id="hname" name="name" class="input" placeholder="e.g. Drink water, Meditate, Read" maxlength="60" required>
        <div class="plan-row">
          <div class="mini-field">
            <label for="htarget">Daily goal</label>
            <input id="htarget" name="target" type="number" class="input" min="1" max="100" value="1" inputmode="numeric" required>
          </div>
          <div class="mini-field grow">
            <label for="hunit">Unit (optional)</label>
            <input id="hunit" name="unit" class="input" placeholder="glasses, hours, pages…" maxlength="20">
          </div>
        </div>
        <button class="btn primary">Add habit</button>
      </form>
    </details>

    <div class="section-head"><h2>Faith, focus & training</h2></div>
    ${namazCard()}
    ${focusCard()}
    ${gymCard()}
    ${roadmapCard()}
    ${visionCard()}
    <p class="footnote">${icon.lock}<span>Habits are just for you. Nobody else sees them, and they don't change your points or rank.</span></p>
  `;
}

// Namaz card on the Habits screen: the next prayer and today's five dots.
function namazCard() {
  const has = namaz.hasPlace();
  const nx = has ? namaz.next(state.today, D.addDays(state.today, 1)) : null;
  const done = namaz.prayedOn(state.today);
  const count = done.filter(Boolean).length;
  return `<a class="tool glass tool-link namaz-tool" href="#namaz" style="--hc:#5eead4">
    <div class="tool-head">
      <span class="h-icon solid">${icon.mosque}</span>
      <span class="h-text"><b>Namaz</b><small>${nx ? `${esc(nx.name)} at ${esc(namaz.clock(nx.at))} · in <span data-namaz-until="${nx.at.getTime()}">${namaz.until(nx.at)}</span>` : 'Prayer times and alerts. Set your place.'}</small></span>
      <span class="namaz-mini" title="${count} of 5 prayed today">${done.map((d) => `<i class="${d ? 'on' : ''}"></i>`).join('')}</span>
    </div>
  </a>`;
}

// ── Notes ──

// A note's text as lines: headings, bullets, numbered items, checkboxes you can tick, lines.
function noteHTML(body, id, maxLines = 0) {
  let lines = body.split('\n');
  const cut = maxLines && lines.length > maxLines;
  if (cut) lines = lines.slice(0, maxLines);
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const out = lines.map((l, i) => {
    const ind = (l.match(/^\s*/)[0].length / 2) | 0;
    const st = ind ? ` style="--ind:${Math.min(ind, 4)}"` : '';
    const t = l.trim();
    let m;
    if (!t) return '<div class="nl-gap"></div>';
    if (/^(-{3,}|—+)$/.test(t)) return '<hr class="nl-hr">';
    if ((m = t.match(/^#{1,2}\s+(.*)$/))) return `<div class="nl-h">${inline(m[1])}</div>`;
    if ((m = t.match(/^(\d+)[.)]\s+(.*)$/))) return `<div class="nl-li nl-num"${st}><span class="nl-mark">${m[1]}.</span><span>${inline(m[2])}</span></div>`;
    if ((m = t.match(/^•\s+(.*)$/))) return `<div class="nl-li"${st}><span class="nl-mark nl-dot"></span><span>${inline(m[1])}</span></div>`;
    if ((m = t.match(/^([☐☑])\s*(.*)$/))) {
      const on = m[1] === '☑';
      return `<div class="nl-li nl-chk ${on ? 'on' : ''}"${st}><button class="nl-box" data-act="note-check" data-id="${esc(id)}" data-line="${i}" aria-pressed="${on}" aria-label="${on ? 'Untick' : 'Tick'}">${icon.check}</button><span>${inline(m[2])}</span></div>`;
    }
    return `<div class="nl-p"${st}>${inline(t)}</div>`;
  });
  return out.join('') + (cut ? '<div class="nl-more">…</div>' : '');
}

function noteCard(n) {
  const at = notes.nextAt(n);
  const c = notes.checkCount(n.body);
  const hasTitle = !!n.title.trim();
  const body = hasTitle ? n.body : n.body.split('\n').slice(1).join('\n');
  return `<article class="note-card glass ${n.priority ? 'pri' : ''}" data-act="note-open" data-id="${esc(n.id)}" data-text="${esc((n.title + ' ' + n.body).toLowerCase())}">
    <h3>${n.priority ? `<span class="note-flag">${icon.flag}</span>` : ''}${esc(notes.titleOf(n))}</h3>
    ${body.trim() ? `<div class="note-render">${noteHTML(body, n.id, 7)}</div>` : ''}
    ${at || c.total || n.priority ? `<footer>
      ${at ? `<span class="note-when">${icon.bell}${esc(notes.whenLabel(at))}${n.repeat !== 'none' ? ` · ${n.repeat}` : ''}</span>` : n.priority ? `<span class="note-when soft">${icon.bell}Daily nudge</span>` : ''}
      ${c.total ? `<span class="note-checks">${c.done}/${c.total}</span>` : ''}
    </footer>` : ''}
  </article>`;
}

function renderNotes() {
  const open = state.noteId && notes.get(state.noteId);
  if (open) return renderNoteEditor(open);
  state.noteId = null;
  notes.dropEmpty();
  const all = notes.sorted();
  const pri = all.filter((n) => n.priority);
  const rest = all.filter((n) => !n.priority);
  const p = notes.prefs();
  const next = all.map((n) => ({ n, at: notes.nextAt(n) })).filter((o) => o.at).sort((a, b) => a.at - b.at)[0];
  $view.innerHTML = `
    <header class="page-head row">
      <div><h1>Notes</h1><p class="lede">${all.length ? `${all.length} note${all.length === 1 ? '' : 's'}${pri.length ? ` · ${pri.length} priority` : ''}` : 'Write it down. Priority notes remind you.'}</p></div>
      <button class="btn primary note-new-btn" data-act="note-new">${icon.plus}New</button>
    </header>
    ${
      next
        ? `<button class="note-next glass" data-act="note-open" data-id="${esc(next.n.id)}">
            <span class="note-next-ic">${icon.bell}</span>
            <span class="grow"><small>Next reminder · ${esc(notes.whenLabel(next.at))}</small><b>${esc(notes.titleOf(next.n))}</b></span>
          </button>`
        : ''
    }
    ${all.length > 3 ? `<input id="note-search" class="input note-search" type="search" placeholder="Search notes" autocomplete="off" value="${esc(state.noteQuery || '')}">` : ''}
    ${pri.length ? `<div class="section-head"><h2>Priority</h2><span class="muted">reminds you</span></div><div class="note-grid">${pri.map(noteCard).join('')}</div>` : ''}
    ${rest.length ? `<div class="section-head"><h2>${pri.length ? 'Other notes' : 'All notes'}</h2><span class="muted">no reminders</span></div><div class="note-grid">${rest.map(noteCard).join('')}</div>` : ''}
    ${
      all.length
        ? ''
        : `<button class="note-empty glass" data-act="note-new">
            <span class="note-empty-ic">${icon.note}</span>
            <b>Your first note</b>
            <small>Lists, checklists and headings. Write “call Sara tomorrow at 5pm” and UltraHabit offers to remind you.</small>
          </button>`
    }
    <section class="panel glass note-prefs">
      <label class="switch-row"><span class="grow"><b>Daily nudge</b><small>Priority notes without a time get one gentle reminder a day, taking turns</small></span>
        <input type="checkbox" class="toggle-switch" data-act="notes-nudge" ${p.nudge ? 'checked' : ''}></label>
      ${p.nudge ? `<label class="nudge-time"><span>Nudge at</span><input type="time" class="input" data-act="notes-nudge-at" value="${esc(p.nudgeAt)}"></label>` : ''}
    </section>
    <p class="footnote">${icon.lock}<span>Only priority notes remind you. Notes are kept on this phone.</span></p>
  `;
  filterNotes();
}

function filterNotes() {
  const q = (state.noteQuery || '').trim().toLowerCase();
  document.querySelectorAll('.note-card').forEach((c) => (c.hidden = !!q && !c.dataset.text.includes(q)));
}

function renderNoteEditor(n) {
  const at = notes.nextAt(n);
  const p = notes.prefs();
  const rep = (v, label) => `<button type="button" data-act="note-repeat" data-v="${v}" ${n.repeat === v ? 'aria-pressed="true" class="on"' : ''}>${label}</button>`;
  $view.innerHTML = `
    <header class="note-top">
      <button class="back link-btn" data-act="note-back">${icon.back}Notes</button>
      <span class="note-saved" id="note-saved" aria-live="polite"></span>
      <button class="btn-ghost-icon" data-act="note-delete" aria-label="Delete note">${icon.trash}</button>
    </header>
    <div class="note-editor glass ${n.priority ? 'pri' : ''}">
      <input id="note-title" class="note-title" placeholder="Title" maxlength="120" autocomplete="off" value="${esc(n.title)}">
      <div class="note-tools" role="toolbar" aria-label="Formatting">
        <button type="button" data-act="note-fmt" data-kind="head" aria-label="Heading"><b>H</b></button>
        <button type="button" data-act="note-fmt" data-kind="bullet" aria-label="Bullet list"><span class="tl-dot"></span>List</button>
        <button type="button" data-act="note-fmt" data-kind="num" aria-label="Numbered list"><b>1.</b>List</button>
        <button type="button" data-act="note-fmt" data-kind="check" aria-label="Checklist">${icon.checkbox}Checklist</button>
        <button type="button" data-act="note-fmt" data-kind="line" aria-label="Divider line">—</button>
        <button type="button" data-act="note-beautify" class="tl-magic" aria-label="Clean up">${icon.sparkle}Clean up</button>
      </div>
      <textarea id="note-body" class="note-body" rows="8" placeholder="Start writing…&#10;&#10;1. Numbered list&#10;- Bullet list&#10;[] Checklist">${esc(n.body)}</textarea>
      <div class="note-smart" id="note-smart" hidden></div>
    </div>
    <section class="note-remind glass ${n.priority ? 'on' : ''}">
      <label class="switch-row">
        <span class="nr-flag">${icon.flag}</span>
        <span class="grow"><b>Priority note</b><small>${n.priority ? 'UltraHabit will remind you about this' : 'Off: this note never reminds you'}</small></span>
        <input type="checkbox" class="toggle-switch" data-act="note-priority" ${n.priority ? 'checked' : ''}>
      </label>
      ${
        n.priority
          ? `<div class="nr-body">
              <label class="nr-label" for="note-when">Remind me at</label>
              <div class="nr-when-row">
                <input id="note-when" type="datetime-local" class="input" data-act="note-when" value="${esc(n.remindAt || '')}">
                ${n.remindAt ? `<button type="button" class="btn-ghost-icon" data-act="note-clear-time" aria-label="Remove the time">${icon.close}</button>` : ''}
              </div>
              ${n.remindAt ? `<div class="nr-repeat" role="group" aria-label="Repeat">${rep('none', 'Once')}${rep('daily', 'Every day')}${rep('weekly', 'Every week')}</div>` : ''}
              <p class="nr-hint">${
                at
                  ? `${icon.bell}Next: <b>${esc(notes.whenLabel(at))}</b>`
                  : n.remindAt
                    ? 'That time has passed. Pick a new one.'
                    : p.nudge
                      ? `No time set, so you'll get a gentle nudge at ${esc(p.nudgeAt)} (taking turns with other priority notes).`
                      : 'No time set. Pick one, or turn on the daily nudge on the Notes screen.'
              }</p>
            </div>`
          : ''
      }
    </section>
  `;
  requestAnimationFrame(() => {
    const ta = document.getElementById('note-body');
    if (ta) growNote(ta);
    noteSmart();
  });
}

function growNote(ta) {
  ta.style.height = 'auto';
  ta.style.height = Math.max(180, ta.scrollHeight + 4) + 'px';
}

// Saves what's typed (shortly after typing stops) and refreshes the widget and reminders.
let noteSaveTimer = 0;
function noteTyped() {
  const id = state.noteId;
  const title = document.getElementById('note-title');
  const body = document.getElementById('note-body');
  if (!id || !title || !body) return;
  clearTimeout(noteSaveTimer);
  noteSaveTimer = setTimeout(() => saveNoteNow(), 350);
  noteSmart();
}

function saveNoteNow() {
  clearTimeout(noteSaveTimer);
  const title = document.getElementById('note-title');
  const body = document.getElementById('note-body');
  if (!state.noteId || !title || !body) return;
  const n = notes.get(state.noteId);
  if (!n || (n.title === title.value && n.body === body.value)) return;
  notes.update(state.noteId, { title: title.value, body: body.value });
  const s = document.getElementById('note-saved');
  if (s) s.textContent = 'Saved';
  try {
    syncWidget();
  } catch {}
}

// The "smart" chip: a time spotted in the note, offered as the reminder.
function noteSmart() {
  const box = document.getElementById('note-smart');
  const n = state.noteId && notes.get(state.noteId);
  if (!box || !n) return;
  const text = `${document.getElementById('note-title')?.value || ''}\n${document.getElementById('note-body')?.value || ''}`;
  const hit = notes.detectTime(text);
  const iso = hit ? notes.localISO(hit.at) : '';
  if (!hit || (n.priority && n.remindAt === iso) || state.noteSmartNo === iso) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.innerHTML = `<button type="button" class="smart-chip" data-act="note-smart" data-at="${iso}">
      ${icon.sparkle}<span><small>Spotted “${esc(hit.phrase)}”</small><b>Remind me ${esc(notes.whenLabel(hit.at))}</b></span></button>
    <button type="button" class="btn-ghost-icon" data-act="note-smart-no" data-at="${iso}" aria-label="No thanks">${icon.close}</button>`;
}

function openNote(id) {
  saveNoteNow();
  state.noteId = id;
  state.noteSmartNo = null;
  if (location.hash !== '#notes') location.hash = '#notes';
  else render();
  window.scrollTo(0, 0);
}

function closeNote() {
  saveNoteNow();
  state.noteId = null;
  render();
  window.scrollTo(0, 0);
}

// Writing helpers in the note: lists that carry on with Enter, "- " → •, "[] " → ☐.
document.addEventListener('beforeinput', (e) => {
  const ta = e.target;
  if (ta.id !== 'note-body' || !(e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph')) return;
  if (ta.selectionStart !== ta.selectionEnd) return;
  const r = notes.continueList(ta.value, ta.selectionStart);
  if (!r) return;
  e.preventDefault();
  ta.value = r.value;
  ta.setSelectionRange(r.caret, r.caret);
  growNote(ta);
  noteTyped();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'note-body') {
    const ta = e.target;
    if (ta.selectionStart === ta.selectionEnd) {
      const r = notes.autoMarkers(ta.value, ta.selectionStart);
      if (r) {
        ta.value = r.value;
        ta.setSelectionRange(r.caret, r.caret);
      }
    }
    growNote(ta);
    noteTyped();
  } else if (e.target.id === 'note-title') noteTyped();
  else if (e.target.id === 'note-search') {
    state.noteQuery = e.target.value;
    filterNotes();
  }
});
// Toolbar buttons keep the keyboard open (they don't take focus from the note).
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.note-tools button')) e.preventDefault();
});
document.addEventListener('change', (e) => {
  const act = e.target.dataset?.act;
  if (act === 'note-priority') {
    saveNoteNow();
    const on = e.target.checked;
    const n = notes.get(state.noteId);
    const hit = on && n && !n.remindAt ? notes.detectTime(`${n.title}\n${n.body}`) : null;
    notes.update(state.noteId, { priority: on, ...(hit ? { remindAt: notes.localISO(hit.at) } : {}) });
    if (on) {
      if (notificationsAvailable()) ensureNotifications().catch(() => {});
      toast(hit ? `Priority. Reminder set for ${notes.whenLabel(hit.at)}.` : 'Priority note: UltraHabit will remind you.');
    }
    render();
  } else if (act === 'note-when') {
    saveNoteNow();
    notes.update(state.noteId, { remindAt: e.target.value || null });
    render();
  } else if (act === 'notes-nudge') {
    notes.setPrefs({ nudge: e.target.checked });
    render();
  } else if (act === 'notes-nudge-at' && e.target.value) {
    notes.setPrefs({ nudgeAt: e.target.value });
    render();
  }
});

// ── Namaz ──

// The day as an arc from Fajr to Isha, with each prayer on it and the sun (or moon) now.
function namazArc(list, now) {
  if (!list.length) return '';
  const start = list[0].at.getTime() - 40 * 60000, end = list[4].at.getTime() + 60 * 60000;
  const W = 320, H = 120, cx = W / 2, cy = H - 8, R = 140;
  const pos = (t) => {
    const f = Math.max(0, Math.min(1, (t - start) / (end - start)));
    const a = Math.PI * (1 - f);
    return [cx + R * Math.cos(a), cy - R * 0.72 * Math.sin(a)];
  };
  const nowT = now.getTime();
  const [sx, sy] = pos(nowT);
  const night = nowT < start || nowT > end;
  const pts = list
    .map((p) => {
      const [x, y] = pos(p.at.getTime());
      return `<circle class="arc-dot ${p.at <= now ? 'past' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>
        <text class="arc-name" x="${x.toFixed(1)}" y="${(y + 18).toFixed(1)}">${esc(p.name === "Jumu'ah" ? 'Jumu.' : p.name)}</text>`;
    })
    .join('');
  // the walked part of the arc
  const f = Math.max(0, Math.min(1, (nowT - start) / (end - start)));
  const arcPath = (to) => {
    let d = '';
    for (let k = 0; k <= 40; k++) {
      const [x, y] = pos(start + ((end - start) * to * k) / 40);
      d += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d;
  };
  return `<svg class="namaz-arc" viewBox="0 0 ${W} ${H + 14}" aria-hidden="true">
    <path class="arc-track" d="${arcPath(1)}"/>
    ${f > 0 ? `<path class="arc-walk" d="${arcPath(f)}"/>` : ''}
    ${pts}
    ${night ? '' : `<circle class="arc-sun-glow" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="13"/><circle class="arc-sun" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7"/>`}
  </svg>`;
}

function renderNamaz() {
  const s = namaz.load();
  const has = namaz.hasPlace(s);
  const today = state.today, tomorrow = D.addDays(today, 1);
  const now = new Date();
  const list = has ? namaz.prayersFor(today, s) : [];
  const nx = has ? namaz.next(today, tomorrow, now, s) : null;
  const cur = has ? namaz.current(today, now, s) : null;
  const done = namaz.prayedOn(today, s);
  const count = done.filter(Boolean).length;
  const streak = namaz.streak(today, D.addDays, s);
  const msgIndex = (state.namazMsg ?? new Date().getDate()) % namaz.MESSAGES.length;
  const onPhone = notificationsAvailable();
  const sunrise = has ? namaz.sunriseFor(today, s) : null;

  $view.innerHTML = `
    <header class="page-head">
      <a class="back" href="#habits">${icon.back}Habits</a>
      <h1>Namaz</h1>
      <p class="lede">${has ? `${esc(s.place || 'Your location')} · ${esc(namaz.METHODS[s.method].name)}${s.asr === 'hanafi' ? ' · Hanafi Asr' : ''}` : 'Set your place to get prayer times and alerts.'}</p>
    </header>

    ${
      has && nx
        ? `<section class="namaz-hero">
            ${namazArc(list, now)}
            <p class="caps">${cur && !done[cur.i] ? `Now · ${esc(cur.name)} time` : 'Next prayer'}</p>
            <h2 class="namaz-next">${esc(cur && !done[cur.i] ? cur.name : nx.name)}</h2>
            <p class="namaz-when">${
              cur && !done[cur.i]
                ? `Started at ${esc(namaz.clock(cur.at))}. ${esc(nx.name)} in <b data-namaz-until="${nx.at.getTime()}">${namaz.until(nx.at, now)}</b>`
                : `${esc(namaz.clock(nx.at))}${nx.day !== today ? ' tomorrow' : ''} · in <b data-namaz-until="${nx.at.getTime()}">${namaz.until(nx.at, now)}</b>`
            }</p>
            ${cur && !done[cur.i] ? `<button class="hero-btn namaz-pray-now" data-act="namaz-pray" data-i="${cur.i}">${icon.check}I prayed ${esc(cur.name)}</button>` : ''}
          </section>`
        : ''
    }

    <button class="namaz-msg glass" data-act="namaz-msg" aria-label="Show another reminder">
      <span class="namaz-eye">${icon.eye}</span>
      <span><b>${esc(namaz.MESSAGES[msgIndex])}</b><small>Tap for another reminder</small></span>
    </button>

    ${
      has
        ? `<div class="section-head"><h2>Today</h2><span class="namaz-count">${count}/5 prayed${streak ? ` · ${streak}-day streak` : ''}</span></div>
          <ul class="list namaz-list">
            ${list
              .map((p) => {
                const isNow = cur && cur.i === p.i;
                const future = p.at > now;
                const missed = !future && !done[p.i] && !isNow;
                return `<li class="namaz-row glass ${done[p.i] ? 'done' : ''} ${isNow ? 'now' : ''} ${missed ? 'missed' : ''}">
                  <span class="namaz-time"><b>${esc(namaz.clock(p.at))}</b><small>${esc(p.name)}</small></span>
                  <span class="namaz-state">${done[p.i] ? 'Prayed' : isNow ? 'Now' : missed ? 'Qaza: pray it when you can' : `in ${namaz.until(p.at, now)}`}</span>
                  <button class="namaz-check" data-act="namaz-pray" data-i="${p.i}" aria-pressed="${done[p.i]}" aria-label="${done[p.i] ? 'Not prayed' : 'Prayed'}: ${esc(p.name)}" ${future && !done[p.i] ? 'disabled' : ''}>${icon.check}</button>
                </li>`;
              })
              .join('')}
          </ul>
          ${sunrise ? `<p class="footnote">${icon.sun}<span>Sunrise ${esc(namaz.clock(sunrise))}. Fajr ends then.</span></p>` : ''}`
        : ''
    }

    <section class="panel glass settings namaz-settings">
      <div class="panel-head"><h2>Place</h2><span>${has ? esc(s.place || '') : 'Not set'}</span></div>
      <div class="btn-row" style="margin-top:10px"><button class="btn secondary" data-act="namaz-locate">${icon.pin}Use my location</button></div>
      <label class="field-label" for="namaz-city">Or pick a city</label>
      <select id="namaz-city" class="input" data-act="namaz-city">
        <option value="">Choose…</option>
        ${namaz.CITIES.map((c) => `<option value="${esc(c[0])}" ${s.place === c[0] ? 'selected' : ''}>${esc(c[0])}</option>`).join('')}
      </select>
      <label class="field-label" for="namaz-method">Calculation method</label>
      <select id="namaz-method" class="input" data-act="namaz-method">
        ${Object.entries(namaz.METHODS).map(([id, m]) => `<option value="${id}" ${s.method === id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
      </select>
      <p class="field-label">Asr time</p>
      <div class="seg seg-flush" role="group" aria-label="Asr time">
        <button type="button" data-act="namaz-asr" data-value="standard" aria-pressed="${s.asr !== 'hanafi'}">Standard</button>
        <button type="button" data-act="namaz-asr" data-value="hanafi" aria-pressed="${s.asr === 'hanafi'}">Hanafi</button>
      </div>
    </section>

    <section class="panel glass settings">
      <div class="panel-head"><h2>Alerts</h2></div>
      <label class="switch-row">
        <span class="grow"><b>Alert at each prayer time</b><small>With “Allah is always watching you”, and Prayed ✓ / In 10 min buttons</small></span>
        <input type="checkbox" class="toggle-switch" data-act="namaz-alerts" ${s.alerts ? 'checked' : ''}>
      </label>
      <label class="switch-row ${s.alerts ? '' : 'is-off'}">
        <span class="grow"><b>Check 25 min later</b><small>“Have you prayed?” if it isn't marked yet</small></span>
        <input type="checkbox" class="toggle-switch" data-act="namaz-nudge" ${s.nudge ? 'checked' : ''} ${s.alerts ? '' : 'disabled'}>
      </label>
      ${onPhone ? `<div class="btn-row" style="margin-top:12px"><button class="btn secondary" data-act="namaz-test">${icon.bell}Try an alert</button></div>` : `<p class="settings-note">Alerts work in the UltraHabit Android app.</p>`}
    </section>
  `;
}

// Roadmap card on the Habits screen.
function roadmapCard() {
  const all = roadmap.list();
  const sub = all.length
    ? all.map((r) => `${esc(r.title)} ${roadmap.doneCount(r)}/${r.steps.length}`).slice(0, 2).join(' · ')
    : 'Plan a big target as steps on a road. Tick them off as you go.';
  return `<a class="tool glass tool-link" href="#roadmap" data-act="roadmap-list" style="--hc:var(--green)">
    <div class="tool-head">
      <span class="h-icon solid">${icon.road}</span>
      <span class="h-text"><b>Roadmaps</b><small>${sub}</small></span>
      <span class="tool-go">${all.length ? 'Open' : 'Start'}</span>
    </div>
  </a>`;
}

// Vision board card on the Habits screen (js/vision.js).
function visionCard() {
  const v = vision.summary();
  return `<a class="tool glass tool-link" href="#vision" style="--hc:var(--green)">
    <div class="tool-head">
      <span class="h-icon solid">${icon.vision}</span>
      <span class="h-text"><b>Vision board</b><small>${v ? `${v.count} ${v.count === 1 ? 'dream' : 'dreams'} · ${esc(v.next)}` : 'Your dreams as a wallpaper that shows the next step.'}</small></span>
      <span class="tool-go">${v ? 'Open' : 'Start'}</span>
    </div>
  </a>`;
}

// #vision: the editor draws itself into #uv-root after each render (vision.mount in render()).
function renderVision() {
  $view.innerHTML = `
    <header class="page-head">
      <a class="back" href="#habits">${icon.back}Habits</a>
      <h1>Vision board</h1>
      <p class="lede">Your dreams on your wallpaper. Each sticker shows the step you're on, and moves on when you tick it.</p>
    </header>
    <div id="uv-root"></div>`;
}

// ── Roadmaps ──

// #roadmap: your roadmaps, or the one you opened (state.roadmapId) drawn as a road.
function renderRoadmap() {
  const r = state.roadmapId && roadmap.get(state.roadmapId);
  if (!r) {
    const all = roadmap.list();
    $view.innerHTML = `
      <header class="page-head">
        <a class="back" href="#habits">${icon.back}Habits</a>
        <h1>Roadmaps</h1>
        <p class="lede">Turn a big target into steps. Each step is a stop on the road; tick it off when you get there.</p>
      </header>
      <form class="add-row" data-form="roadmap-new" autocomplete="off">
        <label for="rmtitle" class="sr-only">New roadmap</label>
        <input id="rmtitle" name="title" class="input" placeholder="Target, e.g. Get a job abroad" maxlength="80" required>
        <button class="btn-icon primary" aria-label="Create roadmap">${icon.plus}</button>
      </form>
      ${
        all.length
          ? `<div class="rm-list">${all
              .map((x) => {
                const n = x.steps.length, done = roadmap.doneCount(x), next = x.steps[roadmap.position(x)];
                return `<button class="rm-card glass" data-act="roadmap-open" data-id="${esc(x.id)}">
                  <b>${esc(x.title)}</b>
                  <small>${n ? `${done} of ${n} steps${next ? ` · next: ${esc(next.title)}` : ' · reached 🎉'}` : 'No steps yet'}</small>
                  <span class="rm-mini">${x.steps.map((st) => `<i class="${st.done ? 'on' : ''}"></i>`).join('')}<i class="goal"></i></span>
                </button>`;
              })
              .join('')}</div>`
          : `<p class="empty">No roadmaps yet. Name a target above, then add the steps to get there.</p>`
      }
    `;
    return;
  }

  const n = r.steps.length, at = roadmap.position(r), done = roadmap.doneCount(r);
  const today = state.today;
  const head = `
    <header class="page-head">
      <button class="back link-btn" data-act="roadmap-list">${icon.back}Roadmaps</button>
      <h1>${esc(r.title)}</h1>
      <p class="lede">${n ? `${done} of ${n} steps done${at < n ? ` · next: ${esc(r.steps[at].title)}` : ' · target reached!'}` : 'Add the steps that get you there.'}</p>
      ${n ? `<div class="bar rm-bar"><div class="bar-fill" style="width:${Math.round((done / n) * 100)}%"></div></div>` : ''}
    </header>`;

  // Reorder mode: the steps as a list, last step on top (like the road). Drag the handles.
  if (state.rmReorder && n > 1) {
    $view.innerHTML = `${head}
      <div class="rm-tools"><p class="small">Drag <span class="rm-grip-ic">${icon.grip}</span> to change the order. The top step is closest to the goal.</p>
        <button class="btn primary" data-act="roadmap-reorder-done">${icon.check}Done</button></div>
      <ol class="rm-order" data-rm-order>
        ${[...r.steps].reverse().map((st) => `<li class="rm-order-row glass ${st.done ? 'done' : ''}" data-id="${esc(st.id)}">
            <span class="rm-grip" aria-hidden="true">${icon.grip}</span>
            <span class="rm-order-text"><b>${esc(st.title)}</b>${st.date ? `<small>By ${esc(D.shortDate(st.date))}</small>` : ''}</span>
            <span class="rm-order-btns">
              <button class="btn-ghost-icon" data-act="roadmap-nudge" data-id="${esc(st.id)}" data-dir="1" aria-label="Move ${esc(st.title)} up">${icon.up}</button>
              <button class="btn-ghost-icon" data-act="roadmap-nudge" data-id="${esc(st.id)}" data-dir="-1" aria-label="Move ${esc(st.title)} down">${icon.down}</button>
            </span>
          </li>`).join('')}
      </ol>`;
    return;
  }

  // The road climbs from Start (bottom) through every step to the goal (top).
  const GAP = 104, TOP = 84;
  const raw = [{ kind: 'start' }, ...r.steps.map((st, i) => ({ kind: 'step', st, i })), { kind: 'goal' }];
  const last = raw.length - 1;
  const pts = raw.map((p, k) => ({ ...p, x: k === 0 || k === last ? 50 : k % 2 ? 24 : 76, y: TOP + (last - k) * GAP }));
  const H = pts[0].y + 52;
  const seg = (a, b) => {
    const my = (a.y + b.y) / 2;
    return `C ${a.x} ${my} ${b.x} ${my} ${b.x} ${b.y}`;
  };
  const path = (upTo) => pts.slice(0, upTo + 1).reduce((d, p, k) => (k ? `${d} ${seg(pts[k - 1], p)}` : `M ${p.x} ${p.y}`), '');
  const reached = at + (at >= n ? 2 : 1); // road walked: Start + done steps (+ goal when finished)
  const nodes = pts
    .map((p) => {
      const side = p.x < 50 ? 'right' : p.x > 50 ? 'left' : 'below';
      if (p.kind === 'start')
        return `<div class="rm-node start" style="left:${p.x}%;top:${p.y}px"><span>${icon.flag}</span><div class="rm-label below"><small>Start</small></div></div>`;
      if (p.kind === 'goal')
        return `<div class="rm-node goal ${at >= n && n ? 'done' : ''}" style="left:${p.x}%;top:${p.y}px"><span>${icon.trophy}</span>
          <div class="rm-label above goal-label"><small>${at >= n && n ? 'Reached' : 'Goal'}</small><b>${esc(r.title)}</b></div></div>`;
      const { st } = p;
      const late = !st.done && st.date && st.date < today;
      const cls = st.done ? 'done' : p.i === at ? 'here' : '';
      return `<div class="rm-node ${cls}" style="left:${p.x}%;top:${p.y}px">
        <button class="rm-dot" data-act="roadmap-step" data-id="${esc(st.id)}" aria-pressed="${st.done}" aria-label="${st.done ? 'Not done' : 'Done'}: ${esc(st.title)}">${st.done ? icon.check : `<em>${p.i + 1}</em>`}</button>
        <button class="rm-label ${side}" data-act="roadmap-edit" data-id="${esc(st.id)}" aria-label="Edit step: ${esc(st.title)}">
          ${p.i === at ? '<small class="here-tag">You are here</small>' : ''}
          <b>${esc(st.title)}</b>
          ${st.date ? `<small class="${late ? 'late' : ''}">${late ? 'Was due' : st.done ? 'Planned' : 'By'} ${esc(D.shortDate(st.date))}</small>` : ''}
        </button>
      </div>`;
    })
    .join('');

  $view.innerHTML = `${head}
    <form class="plan glass rm-add" data-form="roadmap-step" autocomplete="off">
      <label class="field-label" for="rmstep">Add a step</label>
      <input id="rmstep" name="title" class="input" placeholder="e.g. Finish IELTS course" maxlength="100" required>
      <div class="plan-row">
        <label for="rmdate" class="sr-only">Target date (optional)</label>
        <input id="rmdate" name="date" type="date" class="input" min="${today}">
        <button class="btn primary">Add step</button>
      </div>
      <p class="small">New steps go just below the goal. Tap a step to edit it${n > 1 ? ', or reorder them' : ''}.</p>
    </form>
    ${n > 1 ? `<div class="rm-tools"><button class="chip-btn" data-act="roadmap-reorder">${icon.grip}Reorder steps</button></div>` : ''}
    <div class="road" style="height:${H}px">
      <svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true">
        <path class="road-bed" d="${path(pts.length - 1)}"/>
        <path class="road-line" d="${path(pts.length - 1)}"/>
        <path class="road-walked" d="${path(Math.min(reached, pts.length) - 1)}"/>
      </svg>
      ${nodes}
    </div>
    <div class="btn-row" style="margin:14px var(--gutter) 0"><button class="btn secondary" data-act="roadmap-delete">${icon.trash}Delete roadmap</button></div>
  `;
}

// Drag to reorder roadmap steps (the list is shown last step first). Listens on the whole
// page once, because screens are drawn off-page and swapped in.
let rmDrag = null;
document.addEventListener('pointerdown', (e) => {
  const grip = e.target.closest?.('[data-rm-order] .rm-grip');
  if (!grip) return;
  e.preventDefault();
  const row = grip.closest('li');
  rmDrag = { row, list: row.parentElement, pointer: e.pointerId, startY: e.clientY };
  row.classList.add('dragging');
});
document.addEventListener('pointermove', (e) => {
  if (!rmDrag || e.pointerId !== rmDrag.pointer) return;
  e.preventDefault();
  const { row, list } = rmDrag;
  row.style.transform = `translateY(${e.clientY - rmDrag.startY}px)`;
  const before = [...list.children].filter((li) => li !== row).find((li) => {
    const b = li.getBoundingClientRect();
    return e.clientY < b.top + b.height / 2;
  });
  if (before !== row.nextElementSibling) {
    const oldTop = row.getBoundingClientRect().top;
    list.insertBefore(row, before || null);
    // keep the row under the finger after it jumps in the list
    rmDrag.startY += row.getBoundingClientRect().top - oldTop;
    row.style.transform = `translateY(${e.clientY - rmDrag.startY}px)`;
  }
}, { passive: false });
const rmDrop = (e) => {
  if (!rmDrag || e.pointerId !== rmDrag.pointer) return;
  const { row, list } = rmDrag;
  rmDrag = null;
  row.classList.remove('dragging');
  row.style.transform = '';
  if (state.roadmapId) roadmap.reorder(state.roadmapId, [...list.children].map((li) => li.dataset.id).reverse());
};
document.addEventListener('pointerup', rmDrop);
document.addEventListener('pointercancel', rmDrop);

// Edit one roadmap step: title, date, place on the road, or remove it.
function roadmapStepSheet(stepId) {
  const r = roadmap.get(state.roadmapId);
  const i = r ? r.steps.findIndex((x) => x.id === stepId) : -1;
  if (i < 0) return;
  const st = r.steps[i];
  document.getElementById('rm-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.id = 'rm-sheet';
  sheet.className = 'sheet-backdrop';
  sheet.innerHTML = `
    <form class="sheet glass rm-sheet" role="dialog" aria-modal="true" aria-labelledby="rm-sheet-title" autocomplete="off">
      <p class="caps" id="rm-sheet-title">Step ${i + 1} of ${r.steps.length}</p>
      <label class="field-label" for="rm-edit-title">Step</label>
      <input id="rm-edit-title" name="title" class="input" maxlength="100" required value="${esc(st.title)}">
      <label class="field-label" for="rm-edit-date">Target date (optional)</label>
      <input id="rm-edit-date" name="date" type="date" class="input" value="${esc(st.date || '')}">
      <div class="rm-move">
        <button type="button" class="chip-btn" data-move="1" ${i >= r.steps.length - 1 ? 'disabled' : ''}>${icon.up}Closer to goal</button>
        <button type="button" class="chip-btn" data-move="-1" ${i <= 0 ? 'disabled' : ''}>${icon.down}Closer to start</button>
      </div>
      <div class="sheet-actions">
        <button type="button" class="btn secondary" data-del>${icon.trash}Remove</button>
        <button class="btn primary">Save</button>
      </div>
    </form>`;
  document.body.appendChild(sheet);
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  const form = sheet.querySelector('form');
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) return close();
    const move = e.target.closest('[data-move]');
    if (move) {
      roadmap.editStep(r.id, st.id, form.title.value, form.date.value);
      roadmap.moveStep(r.id, st.id, i + Number(move.dataset.move));
      sheet.remove();
      render();
      roadmapStepSheet(st.id);
      return;
    }
    if (e.target.closest('[data-del]')) {
      if (!confirm(`Remove the step “${st.title}”?`)) return;
      roadmap.removeStep(r.id, st.id);
      close();
      render();
    }
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.title.value.trim()) return;
    roadmap.editStep(r.id, st.id, form.title.value, form.date.value);
    close();
    render();
    toast('Step saved.');
  });
}

// ── Gym ──

// 150 → "2 min 30 s", 120 → "2 min", 45 → "45 s"
const restLabel = (sec) => (sec < 60 ? `${sec} s` : sec % 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec / 60} min`);

function renderGym() {
  const plan = gym.loadPlan();
  const picking = !plan || state.gymPicking;

  if (picking) {
    $view.innerHTML = `
      <header class="page-head">
        <a class="back" href="#habits">${icon.back}Habits</a>
        <h1>Gym plan</h1>
        <p class="lede">Pick your goal. You get a fixed weekly routine, a reminder on workout days and a guide for every exercise.</p>
      </header>
      <div class="goal-list">
        ${Object.entries(gym.GOALS)
          .map(
            ([id, g]) => `<button class="goal glass ${plan?.goal === id ? 'on' : ''}" data-act="gym-goal" data-goal="${id}">
              <b>${esc(g.name)}</b><span>${esc(g.blurb)}</span><small>${g.days} days a week</small></button>`
          )
          .join('')}
      </div>
      ${plan ? `<div class="btn-row" style="margin:16px var(--gutter) 0"><button class="btn secondary" data-act="gym-cancel-pick">Keep ${esc(gym.GOALS[plan.goal].name)}</button></div>` : ''}
    `;
    return;
  }

  const days = gym.week(plan, state.today);
  const day = state.gymDay && days.some((d) => d.day === state.gymDay) ? state.gymDay : state.today;
  const w = gym.workoutFor(plan, day);
  const done = !!plan.done[day];
  const canFinish = day <= state.today;

  const strip = days
    .map((d) => {
      const name = d.workout ? d.workout.short : 'Rest';
      return `<button class="gday ${d.day === day ? 'sel' : ''} ${d.day === state.today ? 'today' : ''} ${d.done ? 'done' : ''} ${d.workout ? '' : 'rest'}" data-act="gym-day" data-day="${d.day}">
        <small>${esc(D.weekdayShort(d.day).slice(0, 3))}</small><span>${d.done ? icon.check : esc(name)}</span></button>`;
    })
    .join('');

  const list = w
    ? w.items
        .map(([id, sets, reps, rest], i) => {
          const ex = gym.EXERCISES[id];
          const restTxt = rest ? ` · rest ${restLabel(rest)}` : '';
          return `<details class="ex glass">
            <summary><span class="ex-n">${i + 1}</span><span class="ex-t"><b>${esc(ex.name)}</b><small>${sets > 1 ? `${sets} × ` : ''}${esc(reps)}${restTxt}</small></span></summary>
            <ol class="ex-how">${ex.how.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
            <p class="ex-tip">${icon.bolt}${esc(ex.tip)}</p>
            <div class="ex-actions">
              ${rest ? `<button class="btn secondary" data-act="gym-rest" data-sec="${rest}" data-name="${esc(ex.name)}">${icon.timer}Rest ${restLabel(rest)}</button>` : ''}
              <a class="btn secondary" href="${esc(gym.videoLink(id))}" target="_blank" rel="noopener">${icon.play}Watch how</a>
            </div>
          </details>`;
        })
        .join('')
    : '';

  $view.innerHTML = `
    <header class="page-head">
      <a class="back" href="#habits">${icon.back}Habits</a>
      <h1>${esc(gym.GOALS[plan.goal].name)}</h1>
      <p class="lede">${esc(gym.GOALS[plan.goal].blurb)} <button class="link-btn" data-act="gym-change">Change goal</button></p>
    </header>
    <div class="gweek">${strip}</div>
    ${
      w
        ? `<section class="gtoday glass" style="--hc:#ff9ed2">
            <span class="h-icon solid">${habitIcon('gym', 20)}</span>
            <span class="h-text"><b>${esc(w.name)}${day === state.today ? ' · today' : ` · ${esc(D.weekday(day))}`}</b><small>${esc(w.focus)} · ${w.items.length} exercises · ~${gym.minutes(w)} min</small></span>
            ${timer.current()?.taskId === GYM_REST && !timer.current().finished ? timerChip() : ''}
          </section>
          <p class="ex-hint">Tap an exercise to see how to do it.</p>
          <div class="ex-list">${list}</div>
          ${
            canFinish
              ? `<button class="btn ${done ? 'secondary' : 'primary'} block gym-finish" data-act="gym-done" data-day="${day}">${done ? `${icon.check}Done · tap to undo` : `${icon.check}Finish workout`}</button>`
              : ''
          }`
        : `<p class="empty">Rest day. Sleep well, eat protein, maybe a walk. Muscles grow when you rest.</p>`
    }
    <section class="panel glass settings">
      <div class="panel-head"><h2>Workout reminder</h2></div>
      <p class="settings-note">On workout days you get a notification with the plan for the day.</p>
      <div class="field-row"><label for="gym-time">Time</label><input id="gym-time" type="time" class="input" value="${esc(plan.remindAt)}" data-act="gym-time"></div>
    </section>
    <div class="btn-row" style="margin:14px var(--gutter) 0"><button class="btn secondary" data-act="gym-stop">Stop gym plan</button></div>
  `;
}

function heatmap() {
  const counts = new Map(countsFromTasks(state.tasks).map((r) => [r.d, r]));
  const cells = [];
  for (let i = 34; i >= 0; i--) {
    const d = D.addDays(state.today, -i);
    const r = counts.get(d);
    let level = 0;
    if (r && r.done > 0) {
      const ratio = r.done / r.total;
      level = ratio >= RULES.fullListRatio ? 3 : ratio >= 0.5 ? 2 : 1;
    }
    const label = r ? `${D.shortDate(d)}: ${r.done} of ${r.total} done` : `${D.shortDate(d)}: no tasks`;
    cells.push(`<div class="${level ? 'l' + level : ''} ${i === 0 ? 'today' : ''}" title="${esc(label)}"></div>`);
  }
  return cells.join('');
}

function renderProfile() {
  const u = state.user;
  const week = mySummary(D.startOfWeek(state.today));
  const last30 = mySummary(D.addDays(state.today, -29));
  // "On time" only counts days that are over, so today's open tasks don't drag it down.
  const closed = last30.days.filter((x) => x.d >= D.addDays(state.today, -29) && x.d < state.today);
  const closedTotal = closed.reduce((a, x) => a + x.total, 0);
  const closedDone = closed.reduce((a, x) => a + x.done, 0);
  const onTime = closedTotal ? Math.round((closedDone / closedTotal) * 100) + '%' : '–';

  const board = leaderboard('week');
  const mine = board.find((r) => r.username === u.username);
  const members = state.board ? state.board.profiles.filter((p) => p.username !== u.username) : [];

  $view.innerHTML = `
    <header class="profile-head">
      <label class="photo-pick" for="photo-input" title="Change profile photo">
        ${
          safePhoto(u.avatar_url)
            ? `<img class="avatar me" src="${esc(u.avatar_url)}" alt="">`
            : `<span class="avatar me" aria-hidden="true">${initial(u.username)}</span>`
        }
        <span class="photo-badge" aria-hidden="true">${icon.camera}</span>
        <span class="sr-only">Change profile photo</span>
      </label>
      <input id="photo-input" class="sr-only" type="file" accept="image/*" data-act="photo-change">
      <div class="grow">
        <h1>@${esc(u.username)}</h1>
        <p class="eyebrow">Member since ${esc(D.monthYear(u.created_at))}${mine ? ` · Rank #${mine.rank}` : ''}</p>
      </div>
      <a class="btn-ghost-icon" href="#settings" aria-label="Settings" title="Settings">${icon.gear}</a>
    </header>

    <section class="score-card" aria-label="Points this week">
      <div class="grow">
        <p>Points this week</p>
        <p class="big">${nf(week.points)}</p>
        <p style="margin-top:8px">${week.done} tasks done</p>
      </div>
      <div class="side">
        <p>+${RULES.perTask} for every task done. Bigger lists earn more.</p>
        <a class="link-btn" href="#points">How points work</a>
      </div>
    </section>

    <div class="stats">
      <div class="stat glass"><p class="v">${week.streak}</p><p class="k">Day streak</p></div>
      <div class="stat glass"><p class="v">${onTime}</p><p class="k">Done on time</p></div>
      <div class="stat glass"><p class="v">${last30.done}</p><p class="k">Done in 30 days</p></div>
    </div>

    ${streakCard()}
    ${state.board ? consistencyPanel('pc') : ''}

    <section class="panel glass">
      <div class="panel-head"><h2>Last 5 weeks</h2><span>Share of each day's tasks done</span></div>
      <div class="heat" role="img" aria-label="Completion for the last 35 days">${heatmap()}</div>
      <div class="legend" aria-hidden="true">Less
        <i style="background:rgba(255,255,255,0.08)"></i><i style="background:#166534"></i><i style="background:#22c55e"></i><i style="background:#86efac"></i>More</div>
    </section>

    <div class="section-head"><h2>Members</h2><a href="#rank">See rank</a></div>
    ${
      state.board
        ? members.length
          ? `<div class="members">${members
              .map((p) => `<div class="member">${avatar(p.username, p.avatar_url)}<span>@${esc(p.username)}</span></div>`)
              .join('')}</div>`
          : `<p class="empty">No one else yet. Share the link so friends can join.</p>`
        : `<p class="loading" style="padding:12px var(--gutter)">Loading members…</p>`
    }

    ${getAppHint() ? `<div style="margin: 16px var(--gutter) 0">${getAppHint()}</div>` : ''}
    <a class="settings-link glass" href="#settings">${icon.bell}<span>Settings<small>Notifications, quotes and widgets</small></span>${icon.back}</a>
    <div class="signout"><button class="btn secondary block" data-act="signout">Sign out</button></div>
  `;
}

// ───────────────────────── settings ─────────────────────────

// Fills the Reels counter panel in Settings (needs the phone's answer, so it comes after drawing).
// Settings → Unlock everything: each thing Android blocks, with a ✓ or a Fix button.
async function fillUnlock() {
  const box = document.getElementById('unlock-list');
  if (!box) return;
  const ph = await reels.phone();
  if (!ph) return void document.getElementById('unlock-panel')?.remove();
  if (ph.reels) reels.wanted(true);
  const items = [
    ['notifications', 'Notifications', 'Reminders, prayer alerts, timers', ph.notifications],
    ['exactAlarms', 'Alarms on time', 'Reminders at the exact minute', ph.exactAlarms],
    ['battery', 'Run in the background', 'So the phone doesn\'t stop reminders and widgets', ph.battery],
    ['overlay', 'Display over other apps', 'The timer island while you use other apps', ph.overlay],
    ['reels', 'Reels counter', 'Counts reels and warns you', ph.reels],
  ];
  const left = items.filter((x) => !x[3]).length;
  const count = document.getElementById('unlock-count');
  if (count) count.textContent = left ? `${left} to fix` : 'All on ✓';
  box.innerHTML = items
    .map(
      ([id, title, note, ok]) => `<li class="${ok ? 'ok' : ''}">
        <span class="ul-dot">${ok ? icon.check : ''}</span>
        <span class="grow"><b>${esc(title)}</b><small>${esc(note)}</small></span>
        ${ok ? '<span class="ul-on">On</span>' : `<button class="ta-btn on" data-act="unlock" data-what="${id}">${id === 'reels' ? 'Turn on' : 'Fix'}</button>`}
      </li>`
    )
    .join('');
}

// The reels counter: on by itself if the app may, otherwise Android's own unlock, step by step.
async function reelsUnlockSheet() {
  if (await reels.turnOn()) {
    toast('Reels counter is on ✓');
    return fillUnlock(), fillReels();
  }
  const ph = (await reels.phone()) || {};
  document.getElementById('reels-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.id = 'reels-sheet';
  sheet.className = 'sheet-backdrop';
  const blocked = ph.restricted !== false && ph.android >= 33;
  sheet.innerHTML = `
    <div class="sheet glass reels-guide" role="dialog" aria-modal="true" aria-labelledby="rg-title">
      <p class="caps">Reels counter</p>
      <h2 id="rg-title">Turn it on in 3 steps</h2>
      <ol class="rg-steps">
        ${
          blocked
            ? `<li><b>Try once.</b> Tap <i>Open accessibility</i>, then <i>Installed apps</i> (or <i>Downloaded apps</i>) → <i>UltraHabit reels counter</i>. Android says it's a <i>Restricted setting</i>: tap OK.
                 <button class="ta-btn" data-rg="a11y">Open accessibility</button></li>
               <li><b>Unlock.</b> Tap <i>Open App info</i>, then the <b>⋮</b> menu at the top right → <i>Allow restricted settings</i>, and confirm with your PIN or fingerprint.
                 <button class="ta-btn" data-rg="info">Open App info</button></li>
               <li><b>Turn on.</b> Back in accessibility, open <i>UltraHabit reels counter</i> again and switch it on.
                 <button class="ta-btn" data-rg="a11y">Open accessibility</button></li>`
            : `<li><b>Open accessibility</b>, then <i>Installed apps</i> (or <i>Downloaded apps</i>).<button class="ta-btn" data-rg="a11y">Open accessibility</button></li>
               <li>Pick <i>UltraHabit reels counter</i>.</li>
               <li>Switch it on and tap <i>Allow</i>.</li>`
        }
      </ol>
      <p class="settings-note">It only sees scrolling in Instagram, YouTube, Facebook and TikTok. Only the count is kept, on this phone.</p>
      <details class="rg-adb">
        <summary>Have a computer? Make it one tap</summary>
        <p class="settings-note">With USB debugging on, run this once. UltraHabit can then switch the counter on by itself, and back on if the phone turns it off.</p>
        <p class="settings-note">On Oppo, OnePlus and Realme, first open Developer options and turn on <i>Disable permission monitoring</i>. On Xiaomi: <i>USB debugging (Security settings)</i>.</p>
        <code>${esc(reels.ADB)}</code>
        <button class="ta-btn" data-rg="copy">Copy</button>
      </details>
      <div class="sheet-actions"><button class="btn primary block" data-rg="close">Done</button></div>
    </div>`;
  document.body.appendChild(sheet);
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  sheet.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-rg]');
    if (e.target === sheet || b?.dataset.rg === 'close') return close();
    if (!b) return;
    if (b.dataset.rg === 'a11y') reels.openSettings();
    if (b.dataset.rg === 'info') reels.openAppInfo();
    if (b.dataset.rg === 'copy') {
      try {
        await navigator.clipboard.writeText(reels.ADB);
        toast('Copied');
      } catch {
        toast("Couldn't copy. Select the text instead.", true);
      }
    }
  });
}

async function fillReels() {
  const box = document.getElementById('reels-body');
  if (!box || !reels.available()) return;
  const st = await reels.status();
  const label = document.getElementById('reels-state');
  if (!st) return;
  if (label) label.textContent = st.enabled && st.on ? 'On' : 'Off';
  box.innerHTML = st.enabled
    ? `<div class="reels-count"><b>${st.count}</b><span>reels today · ${st.leave ? `break every ${st.limit}` : `warning every ${st.limit}`}</span></div>
       ${st.breakUntil ? `<p class="notice reels-break">⏳ Reels break until ${esc(new Date(st.breakUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}. Any reel you open now closes again.</p>` : ''}
       <label class="switch-row"><span class="grow"><b>Count reels</b><small>Pause it without turning the service off</small></span>
         <input type="checkbox" class="toggle-switch" data-act="reels-on" ${st.on ? 'checked' : ''}></label>
       <div class="reels-limit"><span class="grow">Warn me after</span>
         <button class="btn-icon" data-act="reels-limit" data-d="-5" aria-label="5 fewer" ${st.limit <= 5 ? 'disabled' : ''}>${icon.minus}</button>
         <output>${st.limit}</output>
         <button class="btn-icon" data-act="reels-limit" data-d="5" aria-label="5 more" ${st.limit >= 100 ? 'disabled' : ''}>${icon.plus}</button>
         <span>reels</span></div>
       <label class="switch-row"><span class="grow"><b>Take a break at the limit</b><small>Closes the app, and any reel you open during the break closes again</small></span>
         <input type="checkbox" class="toggle-switch" data-act="reels-leave" ${st.leave ? 'checked' : ''}></label>
       ${st.leave ? `<div class="reels-limit"><span class="grow">Break for</span>
         <button class="btn-icon" data-act="reels-break" data-d="-1" aria-label="1 minute less" ${st.breakMin <= 1 ? 'disabled' : ''}>${icon.minus}</button>
         <output>${st.breakMin ?? 5}</output>
         <button class="btn-icon" data-act="reels-break" data-d="1" aria-label="1 minute more" ${st.breakMin >= 60 ? 'disabled' : ''}>${icon.plus}</button>
         <span>min</span></div>` : ''}`
    : `<ol class="reels-steps settings-note">
         <li>Tap <b>Turn on</b>, open <b>Installed apps</b> (or Downloaded apps), pick <b>UltraHabit reels counter</b> and switch it on.</li>
         <li>If Android says it's a restricted setting: tap <b>App info</b> below, open the ⋮ menu, choose <b>Allow restricted settings</b>, then try again.</li>
       </ol>
       <p class="settings-note">It only sees scrolling in those four apps. Nothing you watch is read or sent anywhere; only the count is kept, on this phone.</p>
       <div class="btn-row" style="margin-top:12px">
         <button class="btn primary" data-act="reels-enable">Turn on</button>
         <button class="btn secondary" data-act="reels-appinfo">App info</button>
       </div>`;
}

// Settings → Password: current password, then the new one twice.
const PW_MIN = 6; // Supabase's own minimum
const PW_MAX = 72; // longer passwords are cut off by the hash Supabase uses
function passwordPanel() {
  const u = state.user;
  const m = state.pwMsg;
  return `<section class="panel glass settings" id="password-panel">
      <div class="panel-head"><h2>Password</h2><span>@${esc(u.username)}</span></div>
      <form class="pw-form" data-form="change-password" autocomplete="on" novalidate>
        <input type="text" name="username" value="${esc(u.username)}" autocomplete="username" hidden readonly>
        <label class="field-label" for="pw-current">Current password</label>
        <input id="pw-current" name="current" type="password" class="input" autocomplete="current-password" maxlength="${PW_MAX}" required>
        <label class="field-label" for="pw-new">New password</label>
        <input id="pw-new" name="next" type="password" class="input" autocomplete="new-password" minlength="${PW_MIN}" maxlength="${PW_MAX}" placeholder="At least ${PW_MIN} characters" required>
        <label class="field-label" for="pw-new2">New password again</label>
        <input id="pw-new2" name="next2" type="password" class="input" autocomplete="new-password" maxlength="${PW_MAX}" required>
        <p class="pw-msg ${m?.bad ? 'bad' : m ? 'good' : ''}" role="status" aria-live="polite">${m ? esc(m.text) : ''}</p>
        <button class="btn primary block" ${state.pwBusy ? 'disabled' : ''}>${state.pwBusy ? 'Changing…' : 'Change password'}</button>
      </form>
      <p class="settings-note">Your other devices stay signed in. Forgot your password? Sign-in only uses your username, so there's no email to reset it with: it can be reset in Supabase → Authentication → Users.</p>
    </section>`;
}

// After 5 wrong current passwords, wait a minute before trying again.
const pwTries = { wrong: 0, until: 0 };

function renderSettings() {
  const st = getSettings();
  const onPhone = notificationsAvailable();
  const off = !st.notifications || !onPhone;
  const row = (key, title, note, disabled = false) => `
    <label class="switch-row ${disabled ? 'is-off' : ''}">
      <span class="grow"><b>${title}</b><small>${note}</small></span>
      <input type="checkbox" class="toggle-switch" data-act="setting" data-key="${key}" ${st[key] ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
    </label>`;
  const quoteSeg = [
    ['off', 'Off'],
    ['once', '1× a day'],
    ['three', '3× a day'],
  ]
    .map(
      ([id, label]) =>
        `<button type="button" data-act="quote-freq" data-value="${id}" aria-pressed="${st.quotes === id}" ${off ? 'disabled' : ''}>${label}</button>`
    )
    .join('');

  $view.innerHTML = `
    <header class="page-head">
      <a class="back" href="#profile">${icon.back}Profile</a>
      <h1>Settings</h1>
      <p class="lede">Choose what pops up on this phone. These settings are saved on this device only.</p>
    </header>

    ${
      onPhone
        ? '<div id="perm-note"></div>'
        : `<p class="notice">Notifications work in the UltraHabit Android app. On this website they're off.</p>`
    }

    ${reels.available() ? `<section class="panel glass settings unlock" id="unlock-panel">
      <div class="panel-head"><h2>Unlock everything</h2><span id="unlock-count"></span></div>
      <p class="settings-note">Android keeps some things off until you allow them. Fix each one here.</p>
      <ul class="unlock-list" id="unlock-list"><li class="muted">Checking…</li></ul>
    </section>` : ''}

    <section class="panel glass settings">
      <div class="panel-head"><h2>Theme colour</h2><span>${esc(currentTheme().name)}</span></div>
      <p class="settings-note">Red and orange stay for streaks, timers and alerts, so they aren't in the list.</p>
      <div class="themes" role="radiogroup" aria-label="Theme colour">
        ${THEMES.map(
          (t) => `<button type="button" class="theme-swatch" role="radio" data-act="theme" data-theme="${t.id}" aria-checked="${currentTheme().id === t.id}" style="--sw:${t.hex}">
            <span class="theme-dot"></span><small>${esc(t.name)}</small></button>`
        ).join('')}
      </div>
    </section>

    ${passwordPanel()}

    <section class="panel glass settings">
      <div class="panel-head"><h2>Notifications</h2></div>
      ${row('notifications', 'Allow notifications', 'Turn every UltraHabit reminder on or off', !onPhone)}
      ${row('morning', 'Morning plan · 7:00', "Invites you to write down today's tasks", off)}
      ${row('hourly', 'Hourly task reminders · 8:00–22:00', 'One pending task pops up each hour, in shuffled turns', off)}
      ${row('night', 'End-of-day alert · 23:01', 'Red alert with how many tasks are left before midnight', off)}
    </section>

    <section class="panel glass settings" id="reels-panel">
      <div class="panel-head"><h2>Reels counter</h2><span id="reels-state">${reels.available() ? 'Checking…' : 'Android app only'}</span></div>
      <p class="settings-note">Counts the reels and shorts you swipe through in Instagram, YouTube, Facebook and TikTok, and warns you when you reach your limit.</p>
      <div id="reels-body">${reels.available() ? '' : '<p class="settings-note">Works in the UltraHabit Android app.</p>'}</div>
    </section>

    <section class="panel glass settings">
      <div class="panel-head"><h2>Quote notifications</h2><span>${st.quotes === 'three' ? '9:30 · 14:30 · 19:30' : st.quotes === 'once' ? '9:30' : 'Off'}</span></div>
      <p class="settings-note">A short quote to keep you going, different every time.</p>
      <div class="seg seg-flush" data-pill="quotes" role="group" aria-label="Quote notifications">${quoteSeg}</div>
    </section>

    ${
      onPhone
        ? `<section class="panel glass settings">
      <div class="panel-head"><h2>Try it</h2><span>Pops up in 3 seconds</span></div>
      <div class="btn-row" style="margin-top:12px">
        <button class="btn secondary" data-act="test-notify" data-kind="task">Task reminder</button>
        <button class="btn secondary" data-act="test-notify" data-kind="quote">Quote</button>
      </div>
    </section>`
        : ''
    }

    ${
      updater.updatesAvailable()
        ? `<section class="panel glass settings">
      <div class="panel-head"><h2>App version</h2><span id="app-version">${esc(state.versionLabel || '')}</span></div>
      <p class="settings-note">New screens and features arrive by themselves. When a new app version is out, you get a notification, even with the app closed. Tap it, then tap Install.</p>
      <p class="settings-note" id="update-last">${esc(updateCheckLine())}</p>
      <div class="btn-row" style="margin-top:12px"><button class="btn secondary" data-act="check-update">Check for updates</button></div>
    </section>`
        : ''
    }

    ${
      onPhone
        ? `<section class="panel glass settings">
      <div class="panel-head"><h2>Timer outside the app</h2></div>
      <p class="settings-note">The countdown shows in your notifications, and as an island around your selfie camera while you use other apps.</p>
      <ul class="timer-check" id="timer-check"><li>Checking…</li></ul>
      <div class="btn-row" style="margin-top:12px">
        <button class="btn secondary" data-act="notif-settings">Notifications</button>
        <button class="btn secondary" data-act="overlay-settings">Display over apps</button>
      </div>
    </section>`
        : ''
    }

    <section class="panel glass settings">
      <div class="panel-head"><h2>Home-screen widgets</h2><span>Android</span></div>
      <p class="settings-note">Long-press your home screen, tap Widgets, then UltraHabit. Choose from Tasks, Notes, Pomodoro, Gym, Roadmap and Namaz.</p>
    </section>
  `;

  setTimeout(fillReels, 0);
  setTimeout(fillUnlock, 0);
  if (onPhone) {
    Promise.all([timer.health(), timer.cameraSpot()]).then(([h, cam]) => {
      const box = document.getElementById('timer-check');
      if (!box || !h) return;
      const line = (ok, label, note = '') =>
        `<li class="${ok ? 'ok' : 'bad'}"><b>${ok ? '✓' : '✕'}</b>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</li>`;
      box.innerHTML =
        line(h.notifications, 'Notifications for UltraHabit') +
        line(h.channel, '"Focus timer" notifications') +
        line(h.overlay, 'Display over other apps', 'Needed for the island outside the app') +
        (h.running ? line(h.shown, 'Timer notification showing now', h.error || '') : '') +
        `<li class="info">${esc(`${h.phone} · Android ${h.android} · camera ${
          cam.found ? `found` : `not used${cam.holeTop != null ? ` (hole ${Math.round(cam.holeTop)}, page ${Math.round(cam.pageTop)})` : ''}`
        }`)}</li>`;
    });
    notificationPermission().then((perm) => {
      const box = document.getElementById('perm-note');
      if (box && perm === 'denied') {
        box.innerHTML = `<p class="notice">Notifications are blocked for UltraHabit. Turn them on in Android Settings → Apps → UltraHabit → Notifications.</p>`;
      }
    });
  }
}

function renderRank() {
  const rows = leaderboard(state.rankPeriod);
  const top = rows.slice(0, 3);
  const rest = rows.slice(3);
  const me = state.user.username;

  const seg = [
    ['week', 'This week'],
    ['month', 'Month'],
    ['all', 'All time'],
  ]
    .map(
      ([id, label]) =>
        `<button type="button" data-act="period" data-period="${id}" aria-pressed="${state.rankPeriod === id}">${label}</button>`
    )
    .join('');

  const slot = (r, place) => {
    if (!r) return '<div></div>';
    const heights = { 1: 116, 2: 84, 3: 64 };
    return `<div class="podium-slot ${place === 1 ? 'first' : ''}">
      ${avatar(r.username, photoOf(r.username))}
      <span class="name">@${esc(r.username)}${r.username === me ? ' (you)' : ''}</span>
      <div class="podium-block ${place === 1 ? '' : 'glass'}" style="height:${heights[place]}px">
        <span class="place">${place}</span>
        <span class="sub">${nf(r.points)} pts${place === 1 ? `<br>${r.done} tasks done` : ''}</span>
      </div>
    </div>`;
  };

  $view.innerHTML = `
    ${topbar('Rank')}
    <section class="greet"><h2 class="hello">Who showed up</h2><p class="caps">Discipline rank</p></section>
    <div class="seg" data-pill="period" role="group" aria-label="Period">${seg}</div>
    ${
      !state.board
        ? `<p class="loading">Loading rank…</p>`
        : `<div class="podium">${slot(top[1], 2)}${slot(top[0], 1)}${slot(top[2], 3)}</div>
           ${
             rest.length
               ? `<ol class="rank-list">${rest
                   .map(
                     (r) => `<li class="rank-row glass ${r.username === me ? 'me' : ''}" data-key="rank-${esc(r.username)}">
                  <span class="pos">${r.rank}</span>
                  <span class="who"><b>@${esc(r.username)}${r.username === me ? ' (you)' : ''}</b><span>${r.done} tasks done · ${r.streak}-day streak</span></span>
                  <span class="score">${nf(r.points)}</span>
                </li>`
                   )
                   .join('')}</ol>`
               : ''
           }`
    }
    <p class="footnote">${icon.lock}<span>Ranked by points: the more tasks you finish, the higher you go. Others see your photo, points and counts, never task names. <a href="#points">How points work</a></span></p>
  `;
}

function renderPoints() {
  const r = RULES;
  const oneTask = Math.round(1 * r.perTask * r.fullListMultiplier);
  const sevenOfEight = Math.round(7 * r.perTask * r.fullListMultiplier);
  $view.innerHTML = `
    <header class="page-head">
      <a class="back" href="#profile">${icon.back}Profile</a>
      <h1>How points work</h1>
      <p class="lede">More tasks finished means more points. One easy task a day can't top the board.</p>
    </header>
    <ul class="rules">
      <li class="rule glass"><span>Each task finished on its day</span><b>+${r.perTask}</b></li>
      <li class="rule glass"><span>Finish ${Math.round(r.fullListRatio * 100)}% of your list: the day's task points grow by half</span><b>×${r.fullListMultiplier}</b></li>
      <li class="rule glass"><span>Streak bonus: +${r.streakStep} for each day in your streak (up to +${r.streakCap} a day). Days with ${r.streakMinDone}+ tasks done keep it going</span><b>+${r.streakStep}</b></li>
      <li class="rule glass"><span>Each task that slips into Past</span><b class="neg">−${r.missedPenalty}</b></li>
      <li class="rule note"><span>Up to ${r.dailyCap} tasks a day count, so nobody can farm points with junk tasks. A task deleted more than 15 minutes after you added it still counts for its day.</span></li>
    </ul>
    <section class="panel glass" aria-label="Example">
      <div class="panel-head"><h2>Same day, two people</h2></div>
      <div class="compare" style="margin-top:14px">
        <div class="compare-row"><span>Adds 1 task, finishes it</span><b>${oneTask} pts</b></div>
        <div class="bar thick"><div class="bar-fill grey" style="width:${Math.round((oneTask / sevenOfEight) * 84)}%"></div></div>
      </div>
      <div class="compare" style="margin-top:14px">
        <div class="compare-row"><span>Adds 8 tasks, finishes 7</span><b class="win">${sevenOfEight} pts</b></div>
        <div class="bar thick"><div class="bar-fill" style="width:84%"></div></div>
      </div>
    </section>
  `;
}

const errorBox = () => (state.authError ? `<p class="error" role="alert">${esc(state.authError)}</p>` : '');

function renderSignIn() {
  $view.innerHTML = `
    <section class="auth">
      <img class="logo" src="icons/icon-512.png" alt="UltraHabit logo">
      <h1>Welcome back</h1>
      <p class="lede">Sign in to see today's list, your habits and your rank.</p>
      <form class="auth-form glass" data-form="signin" novalidate>
        ${errorBox()}
        <div class="field">
          <label for="user">Username</label>
          <input id="user" name="username" class="input" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="your_name" required>
        </div>
        <div class="field">
          <label for="pass">Password</label>
          <input id="pass" name="password" type="password" class="input" autocomplete="current-password" placeholder="••••••••" required>
        </div>
        <button class="btn primary block" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p class="switch">New to UltraHabit? <a href="#signup">Create an account</a></p>
      ${getAppHint()}
      <p class="fine">Your tasks are private. Only your points appear on the shared rank board.</p>
    </section>
  `;
}

function renderSignUp() {
  const photo = safePhoto(state.pendingPhoto);
  $view.innerHTML = `
    <section class="auth">
      <a class="back" href="#signin">${icon.back}Sign in</a>
      <h1>Create your account</h1>
      <p class="lede">Pick a username your friends will see on the rank board.</p>
      <form class="auth-form glass" data-form="signup" novalidate>
        ${errorBox()}
        <div class="photo-field">
          <label class="photo-pick big" for="signup-photo">
            ${photo ? `<img class="avatar me" src="${esc(photo)}" alt="">` : `<span class="avatar me empty" aria-hidden="true">${icon.camera}</span>`}
            <span class="photo-badge" aria-hidden="true">${icon.plusSm}</span>
          </label>
          <div>
            <label class="photo-label" for="signup-photo">${photo ? 'Change photo' : 'Add a profile photo'}</label>
            <small>Optional. You can change it later.</small>
          </div>
          <input id="signup-photo" class="sr-only" type="file" accept="image/*" data-act="photo-pending">
        </div>
        <div class="field">
          <label for="user">Username</label>
          <input id="user" name="username" class="input" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="your_name" required>
          <small>3–20 characters: lowercase letters, numbers or _</small>
        </div>
        <div class="field">
          <label for="pass">Password</label>
          <input id="pass" name="password" type="password" class="input" autocomplete="new-password" placeholder="At least 6 characters" required>
        </div>
        <div class="field">
          <label for="pass2">Confirm password</label>
          <input id="pass2" name="password2" type="password" class="input" autocomplete="new-password" placeholder="Type it again" required>
        </div>
        <button class="btn primary block" ${state.busy ? 'disabled' : ''}>${state.busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p class="switch">Already have an account? <a href="#signin">Sign in</a></p>
      <p class="fine">Your tasks and habits are private. Others see your username, photo and points.</p>
    </section>
  `;
}

// What the Android home-screen widget shows.
function syncWidget() {
  if (!state.user) {
    syncReminders({ signedIn: false });
    return updateWidget({ signedIn: false });
  }
  syncReminders({
    signedIn: true,
    today: state.today,
    tomorrow: D.addDays(state.today, 1),
    tasks: state.tasks,
    settings: getSettings(),
    workouts: gym.reminders([state.today, D.addDays(state.today, 1)]),
    prayers: namaz.plan([state.today, D.addDays(state.today, 1)]),
    noteAlerts: notes.plan([state.today, D.addDays(state.today, 1)]),
  });
  const today = sections().today;
  // Finished tasks keep counting after you delete them, like their points do.
  const doneToday = state.tasks.filter((t) => t.due_date === state.today && t.done).length;
  const me = mySummary();
  updateWidget({
    signedIn: true,
    date: state.today,
    done: doneToday,
    total: doneToday + today.filter((t) => !t.done).length,
    points: me.todayPoints,
    streak: me.streak,
    habitsDone: state.habits.filter((h) => habitValue(h.id, state.today) >= (h.target || 1)).length,
    habitsTotal: state.habits.length,
    tasks: today.filter((t) => !t.done).slice(0, 6).map((t) => t.title),
    username: state.user.username,
    habits: state.habits.slice(0, 5).map((h) => ({
      name: h.name,
      value: habitValue(h.id, state.today),
      target: h.target || 1,
      unit: h.unit || '',
    })),
    upcoming: sections().future.slice(0, 8).map((t) => ({ title: t.title, date: t.due_date })),
    rank: widgetRank(),
    graph: widgetGraph(),
    gym: widgetGym(),
    namaz: widgetNamaz(),
    roadmap: widgetRoadmap(),
    notes: notes.forWidget(),
    accent: currentTheme().hex,
  });
}

// Today's workout and this week for the Gym widget (null without a plan).
function widgetGym() {
  const plan = gym.loadPlan();
  if (!plan) return null;
  const w = gym.workoutFor(plan, state.today);
  return {
    goal: gym.GOALS[plan.goal].name,
    today: w ? { name: w.name, short: w.short, focus: w.focus, minutes: gym.minutes(w), count: w.items.length, done: !!plan.done[state.today] } : null,
    week: gym.week(plan, state.today).map((d) => ({
      d: 'MTWTFSS'[(new Date(`${d.day}T12:00:00`).getDay() + 6) % 7],
      s: d.workout ? d.workout.short : null,
      done: d.done,
      today: d.day === state.today,
    })),
  };
}

// Today's prayer times for the Namaz widget (null until a place is set).
function widgetNamaz() {
  if (!namaz.hasPlace()) return null;
  const tomorrow = D.addDays(state.today, 1);
  const list = namaz.prayersFor(state.today);
  return {
    place: namaz.load().place,
    prayed: namaz.prayedOn(state.today),
    times: list.map((p) => ({ n: p.name, t: namaz.clock(p.at), ms: p.at.getTime() })),
    tomorrowFajr: namaz.prayersFor(tomorrow)[0]?.at.getTime() || 0,
    tomorrowFajrText: namaz.prayersFor(tomorrow)[0] ? namaz.clock(namaz.prayersFor(tomorrow)[0].at) : '',
  };
}

// The roadmap you touched last, for the Roadmap widget.
function widgetRoadmap() {
  const r = roadmap.latest();
  if (!r) return null;
  return { title: r.title, steps: r.steps.map((st) => ({ t: st.title, done: st.done })), at: roadmap.position(r), done: roadmap.doneCount(r) };
}

// Last 14 days of points for the Consistency widget (you + the top member).
function widgetGraph() {
  const { mine, live, top, theirs } = graphSeries(14);
  return {
    mine: mine.map((x) => x.points),
    live,
    top: theirs ? theirs.map((x) => x.points) : null,
    topName: top ? top.username : '',
    active: activeDays(mine),
    avg: Math.round(mine.reduce((t, x) => t + x.points, 0) / 14),
  };
}

// Your place this week and the top 3, once the rank board has loaded.
function widgetRank() {
  const rows = leaderboard('week');
  if (!rows.length) return null;
  const me = rows.find((r) => r.username === state.user.username);
  return {
    me: me ? me.rank : rows.length,
    of: rows.length,
    points: me ? me.points : 0,
    top: rows.slice(0, 3).map((r) => ({ username: r.username, points: r.points })),
  };
}

// Every redraw goes through here so the motion layer can animate the change.
// Screens are drawn into a draft, then morphed into the real page so that
// elements which stay keep their state and animate smoothly (no flashing).
function render() {
  const page = $view;
  const draft = document.createElement('main');
  $view = draft;
  try {
    drawScreen();
  } finally {
    $view = page;
  }
  motion.update(page, draft, state.user ? route() : location.hash === '#signup' ? 'signup' : 'signin');
  island.draw();
  try {
    vision.sync(); // roadmap ticks reach the vision board and the wallpaper
    if (state.user && route() === 'vision') vision.mount(document.getElementById('uv-root'), { toast });
  } catch {
    /* the vision board must never break the app */
  }
}

function drawScreen() {
  try {
    syncWidget();
  } catch {
    /* the widget must never break the app */
  }
  if (!state.user) {
    $nav.hidden = true;
    location.hash === '#signup' ? renderSignUp() : renderSignIn();
    return;
  }
  const r = route();
  $nav.hidden = false;
  renderNav(r);
  ({
    today: renderToday,
    past: renderPast,
    future: renderFuture,
    habits: renderHabits,
    gym: renderGym,
    roadmap: renderRoadmap,
    vision: renderVision,
    namaz: renderNamaz,
    notes: renderNotes,
    profile: renderProfile,
    rank: renderRank,
    points: renderPoints,
    settings: renderSettings,
  })[r]();
}

// ───────────────────────── actions ─────────────────────────

async function loadMine() {
  const [tasks, habits, habitLogs] = await Promise.all([
    state.store.listTasks(),
    state.store.listHabits(),
    state.store.listHabitLogs(D.addDays(state.today, -34)),
  ]);
  state.tasks = tasks;
  priority.sync(tasks);
  await carryPriority();
  moveDetailsUp();
  state.habits = habits;
  state.habitLogs = habitLogs;
}

// Descriptions written before the database had the column go up once it has it.
async function moveDetailsUp() {
  if (!taskinfo.online(state.store, state.tasks) || state.store.mode === 'demo') return;
  for (const { id, details } of taskinfo.pendingUp(state.tasks)) {
    try {
      replaceTask(await state.store.updateTask(id, { details }));
      taskinfo.forget(id);
    } catch {
      return; // try again next time
    }
  }
}

// A new day: unfinished priority tasks come along to today instead of slipping into Past.
// moved_from keeps the day it was first planned for ("Priority since Mon").
async function carryPriority() {
  for (const t of state.tasks) {
    if (t.done || t.dropped || t.due_date >= state.today || !priority.isPriority(t.id)) continue;
    try {
      const since = t.moved_from && t.moved_from < t.due_date ? t.moved_from : t.due_date;
      replaceTask(await state.store.updateTask(t.id, { due_date: state.today, moved_from: since }));
    } catch {
      /* offline: sections() still shows it in Today; tried again next time */
    }
  }
}

async function addHabit(name, target, unit) {
  const habit = await state.store.addHabit({ name, target, unit: unit || null });
  state.habits.push(habit);
}

async function logHabit(id, value) {
  const log = await state.store.setHabitLog(id, state.today, Math.max(0, value));
  state.habitLogs = state.habitLogs.filter((l) => !(l.habit_id === id && l.d === log.d)).concat(log);
}

function replaceTask(updated) {
  state.tasks = state.tasks.map((t) => (t.id === updated.id ? updated : t));
}

async function run(fn) {
  try {
    await fn();
  } catch (err) {
    toast(err.message || 'Something went wrong.', true);
  }
  render();
}

// Ticks a task on or off. Used by the checkbox and by the timer's "Mark done".
async function setDone(task, checked) {
  if (checked) timer.forget(task.id);
  const wasPinned = checked && priority.isPriority(task.id);
  if (wasPinned) priority.remove(task.id);
  let patch = { done: checked };
  if (wasPinned && task.due_date < state.today) {
    // a priority task from an earlier day that hasn't been carried over yet: it counts today
    patch = { done: true, due_date: state.today, moved_from: task.moved_from || task.due_date };
  } else if (checked && task.due_date > state.today) {
    // Finished a Future task early: it moves to today and counts today.
    patch = { done: true, due_date: state.today, moved_from: task.due_date };
  } else if (!checked && task.moved_from && task.moved_from > task.due_date) {
    // Un-ticked an early finish: send it back to its planned day.
    patch = { done: false, due_date: task.moved_from, moved_from: null };
  }
  motion.mark(`task-${task.id}`, checked ? 'just-done' : 'just-undone');
  replaceTask(await state.store.updateTask(task.id, patch));
  if (patch.moved_from && patch.moved_from > state.today) toast('Finished early. It counts for today.');
  const today = sections().today;
  if (checked && today.length > 1 && today.every((x) => x.done)) {
    motion.mark('progress-today', 'celebrate');
    toast('Everything done today. Great work!');
  }
}

const actions = {
  toggle: (el) =>
    run(async () => {
      const task = state.tasks.find((t) => t.id === el.dataset.id);
      await setDone(task, el.checked);
    }),

  'timer-open': (el) => {
    const task = state.tasks.find((t) => t.id === el.dataset.id);
    if (task) showTimerSheet(task);
  },

  'timer-island': () => island.expand(true),

  priority: (el) => {
    const task = state.tasks.find((t) => t.id === el.dataset.id);
    if (!task) return;
    if (priority.isPriority(task.id)) {
      priority.remove(task.id);
      toast(`“${task.title}” is no longer a priority.`);
    } else if (!priority.add(task)) {
      return toast(`You can have ${priority.MAX} priority tasks. Finish or unflag one first.`, true);
    } else {
      if (notificationsAvailable()) ensureNotifications().catch(() => {});
      const n = priority.list().length;
      toast(`Priority ${n} of ${priority.MAX}: “${priority.keyword(task.title)}”. It stays in Today until it's done.`);
    }
    render();
  },

  // Just added, or still in Future: erased completely. Anything older only leaves your
  // lists (dropped) and its day still counts it, so deleting can't dodge the Past penalty.
  // The database enforces the same rule.
  delete: (el) => {
    const task = state.tasks.find((t) => t.id === el.dataset.id);
    if (!task) return;
    const erase = !task.done && (task.due_date > state.today || isFresh(task));
    if (!erase) {
      const effect = task.done
        ? 'You keep its points.'
        : task.due_date < state.today
          ? `The −${RULES.missedPenalty} points for missing it stay.`
          : `It still counts as unfinished today (−${RULES.missedPenalty} points at midnight).`;
      if (!confirm(`Delete "${task.title}"?\n${effect}`)) return;
    }
    run(async () => {
      if (erase) await state.store.deleteTask(task.id);
      const gone = erase ? null : await state.store.updateTask(task.id, { dropped: true });
      timer.forget(task.id);
      if (priority.isPriority(task.id)) priority.remove(task.id);
      await motion.leave(el.closest('[data-key]'));
      if (gone) replaceTask(gone);
      else state.tasks = state.tasks.filter((t) => t.id !== task.id);
      toast('Task deleted.');
    });
  },

  move: (el) =>
    run(async () => {
      const task = state.tasks.find((t) => t.id === el.dataset.id);
      await motion.leave(el.closest('[data-key]'));
      replaceTask(await state.store.updateTask(task.id, { due_date: state.today, moved_from: task.due_date }));
      toast('Moved to today.');
    }),

  'habit-step': (el) =>
    run(async () => {
      const id = el.dataset.id;
      motion.mark(`habit-${id}`, Number(el.dataset.delta) > 0 ? 'bump-up' : 'bump-down');
      await logHabit(id, habitValue(id, state.today) + Number(el.dataset.delta));
    }),

  'habit-toggle': (el) =>
    run(async () => {
      const id = el.dataset.id;
      const h = state.habits.find((x) => x.id === id);
      const nowDone = habitValue(id, state.today) < h.target;
      motion.mark(`habit-${id}`, nowDone ? 'just-done' : 'just-undone');
      await logHabit(id, nowDone ? h.target : 0);
    }),

  'habit-remove': (el) => {
    const h = state.habits.find((x) => x.id === el.dataset.id);
    if (!h || !confirm(`Remove "${h.name}" from your habits?`)) return;
    run(async () => {
      await motion.leave(el.closest('[data-key]'));
      await state.store.archiveHabit(h.id);
      state.habits = state.habits.filter((x) => x.id !== h.id);
    });
  },

  'habit-open': (el) => {
    state.openHabit = state.openHabit === el.dataset.id ? null : el.dataset.id;
    render();
  },

  'pomo-pause': () => {
    timer.pause();
    render();
  },
  'pomo-resume': () => {
    timer.resume();
    render();
  },
  'pomo-next': () => {
    const was = pomo.skip(state.today);
    toast(was === 'focus' ? 'Break time. Stand up, drink water.' : 'Back to focus.');
    render();
  },
  // Full-screen flip clock, screen kept on (js/flipclock.js).
  'pomo-flip': () => flip.open(),
  'flip-close': () => flip.close(),
  'pomo-end': () => {
    pomo.end();
    toast('Focus session ended.');
    render();
  },

  'gym-goal': (el) => {
    const plan = gym.choose(el.dataset.goal);
    state.gymPicking = false;
    state.gymDay = null;
    toast(`${gym.GOALS[plan.goal].name} plan set. Reminders at ${plan.remindAt} on workout days.`);
    if (notificationsAvailable()) ensureNotifications().catch(() => {});
    render();
    window.scrollTo(0, 0);
  },
  'roadmap-list': () => {
    state.roadmapId = null;
    state.rmReorder = false;
    if (location.hash !== '#roadmap') location.hash = '#roadmap';
    else render();
    window.scrollTo(0, 0);
  },
  'roadmap-open': (el) => {
    state.roadmapId = el.dataset.id;
    state.rmReorder = false;
    roadmap.touch(el.dataset.id);
    render();
    // Start at the bottom of the road, so you see where you are.
    requestAnimationFrame(() => (document.querySelector('.rm-node.here') || document.querySelector('.rm-node.start'))?.scrollIntoView({ block: 'center' }));
  },
  'roadmap-step': (el) => {
    const r = roadmap.toggleStep(state.roadmapId, el.dataset.id);
    const st = r?.steps.find((x) => x.id === el.dataset.id);
    if (st?.done) toast(roadmap.position(r) >= r.steps.length ? `Target reached: ${r.title} 🎉` : 'Step done. On to the next.');
    render();
  },
  'roadmap-edit': (el) => roadmapStepSheet(el.dataset.id),
  'task-open': (el) => {
    state.openTask = state.openTask === el.dataset.id ? null : el.dataset.id;
    render();
  },
  'task-edit': (el) => taskEditSheet(el.dataset.id),
  'note-new': () => {
    const n = notes.create();
    openNote(n.id);
    setTimeout(() => document.getElementById('note-body')?.focus(), 350);
  },
  'note-open': (el) => openNote(el.dataset.id),
  'note-back': () => closeNote(),
  'note-delete': () => {
    const n = notes.get(state.noteId);
    if (n && !notes.isEmpty(n) && !confirm(`Delete “${notes.titleOf(n)}”?`)) return;
    notes.remove(state.noteId);
    state.noteId = null;
    render();
    if (n && !notes.isEmpty(n)) toast('Note deleted.');
  },
  'note-check': (el) => {
    const n = notes.get(el.dataset.id);
    if (!n) return;
    // cards without a title show the body from its second line (the first is the title)
    const offset = n.title.trim() ? 0 : 1;
    notes.update(n.id, { body: notes.toggleCheck(n.body, Number(el.dataset.line) + offset) });
    render();
  },
  'note-fmt': (el) => {
    const ta = document.getElementById('note-body');
    if (!ta) return;
    let r;
    if (el.dataset.kind === 'line') {
      const at = ta.selectionEnd;
      const before = ta.value.slice(0, at);
      const ins = (before && !before.endsWith('\n') ? '\n' : '') + '---\n';
      r = { value: before + ins + ta.value.slice(at), caret: at + ins.length };
    } else r = notes.toggleLines(ta.value, ta.selectionStart, ta.selectionEnd, el.dataset.kind);
    ta.value = r.value;
    ta.focus();
    ta.setSelectionRange(r.caret, r.caret);
    growNote(ta);
    noteTyped();
  },
  'note-beautify': () => {
    const ta = document.getElementById('note-body');
    const t = document.getElementById('note-title');
    if (!ta) return;
    const before = ta.value;
    ta.value = notes.beautify(ta.value);
    if (t && t.value.trim()) t.value = t.value.trim().replace(/^[a-z]/, (c) => c.toUpperCase());
    growNote(ta);
    noteTyped();
    toast(before === ta.value ? 'Already tidy ✨' : 'Cleaned up ✨');
  },
  'note-smart': (el) => {
    saveNoteNow();
    notes.update(state.noteId, { priority: true, remindAt: el.dataset.at });
    if (notificationsAvailable()) ensureNotifications().catch(() => {});
    toast(`Reminder set for ${notes.whenLabel(new Date(el.dataset.at))}.`);
    render();
  },
  'note-smart-no': (el) => {
    state.noteSmartNo = el.dataset.at;
    noteSmart();
  },
  'note-repeat': (el) => {
    saveNoteNow();
    notes.update(state.noteId, { repeat: el.dataset.v });
    render();
  },
  'note-clear-time': () => {
    saveNoteNow();
    notes.update(state.noteId, { remindAt: null, repeat: 'none' });
    render();
  },
  'reels-enable': () => reelsUnlockSheet(),
  unlock: (el) => {
    const what = el.dataset.what;
    if (what === 'reels') return reelsUnlockSheet();
    if (what === 'battery') toast('Tap Allow on the next screen.');
    reels.fix(what);
  },
  'reels-appinfo': () => reels.openAppInfo(),
  'reels-break': async (el) => {
    const st = await reels.status();
    if (!st) return;
    const now = st.breakMin ?? 5;
    const d = Number(el.dataset.d) * (now >= 10 ? 5 : 1);
    await reels.set({ breakMin: Math.max(1, Math.min(60, now + d)) });
    fillReels();
  },
  'reels-limit': async (el) => {
    const st = await reels.status();
    if (!st) return;
    await reels.set({ limit: Math.max(5, Math.min(100, st.limit + Number(el.dataset.d))) });
    fillReels();
  },
  'namaz-pray': (el) => {
    const i = Number(el.dataset.i);
    const was = namaz.prayedOn(state.today)[i];
    const list = namaz.setPrayed(state.today, i, !was);
    if (!was) {
      cancelSnooze();
      const all = list.every(Boolean);
      toast(all ? 'All five prayed today. MashaAllah! 🤲' : `${namaz.PRAYERS[i]} prayed. May Allah accept it. 🤲`);
    }
    render();
  },
  'namaz-msg': () => {
    state.namazMsg = ((state.namazMsg ?? new Date().getDate()) + 1) % namaz.MESSAGES.length;
    render();
  },
  'namaz-asr': (el) => {
    namaz.update({ asr: el.dataset.value });
    render();
  },
  'namaz-locate': () => {
    if (!navigator.geolocation) return toast('Location is not available here. Pick a city.');
    toast('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1000) / 1000, lng = Math.round(pos.coords.longitude * 1000) / 1000;
        namaz.update({ lat, lng, place: `My location (${lat.toFixed(2)}, ${lng.toFixed(2)})` });
        toast('Prayer times set for where you are.');
        if (notificationsAvailable()) ensureNotifications().catch(() => {});
        render();
      },
      () => toast('Could not get your location. Allow location for UltraHabit, or pick a city.'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 6 * 3600 * 1000 }
    );
  },
  'namaz-test': () => {
    const nx = namaz.next(state.today, D.addDays(state.today, 1));
    snoozeNamaz(`🕌 ${nx ? nx.name : 'Prayer'} · test`, `It's time to pray. ${namaz.MESSAGES[0]}`, { kind: 'namaz', day: state.today, prayer: nx ? nx.i : 0, test: true }, 0.05);
    toast('A test alert pops up in a few seconds.');
  },
  'roadmap-reorder': () => {
    state.rmReorder = true;
    render();
  },
  'roadmap-reorder-done': () => {
    state.rmReorder = false;
    render();
    toast('Order saved.');
  },
  'roadmap-nudge': (el) => {
    const r = roadmap.get(state.roadmapId);
    const i = r ? r.steps.findIndex((x) => x.id === el.dataset.id) : -1;
    if (i < 0) return;
    roadmap.moveStep(r.id, el.dataset.id, i + Number(el.dataset.dir));
    render();
  },
  'roadmap-delete': () => {
    const r = roadmap.get(state.roadmapId);
    if (!r || !confirm(`Delete the roadmap “${r.title}” and its ${r.steps.length} steps?`)) return;
    roadmap.remove(r.id);
    state.roadmapId = null;
    toast('Roadmap deleted.');
    render();
  },

  'gym-change': () => {
    state.gymPicking = true;
    render();
    window.scrollTo(0, 0);
  },
  'gym-cancel-pick': () => {
    state.gymPicking = false;
    render();
  },
  'gym-day': (el) => {
    state.gymDay = el.dataset.day;
    render();
  },
  'gym-rest': (el) => {
    const sec = Number(el.dataset.sec);
    timer.start({ id: GYM_REST, title: `Rest · next set of ${el.dataset.name}` }, sec / 60);
    toast(`Rest ${restLabel(sec)}.`);
    render();
  },
  'gym-done': (el) =>
    run(async () => {
      const day = el.dataset.day;
      const plan = gym.loadPlan();
      const nowDone = !plan?.done[day];
      gym.markDone(day, nowDone);
      // Ticks a "Gym" habit too, if there is one.
      const h = state.habits.find((x) => habitLook(x.name) === habitLook('gym'));
      if (h && day === state.today) await logHabit(h.id, nowDone ? Math.max(h.target, habitValue(h.id, day)) : 0);
      if (nowDone) toast('Workout done. Strong work 💪');
    }),
  'gym-stop': () => {
    if (!confirm('Stop your gym plan? Workout reminders stop too.')) return;
    gym.stopPlan();
    location.hash = '#habits';
    render();
  },

  'habit-preset': (el) =>
    run(async () => {
      await addHabit(el.dataset.name, Number(el.dataset.target), el.dataset.unit);
    }),

  period: (el) => {
    state.rankPeriod = el.dataset.period;
    render();
  },

  // A new key for each range makes the graph a fresh element, so it draws itself in again.
  'chart-range': (el) => {
    state.chartRange = el.dataset.range;
    render();
  },

  'focus-add': () => {
    const input = document.getElementById('newtask');
    input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    input?.focus({ preventScroll: true });
  },

  'check-update': async (el) => {
    el.disabled = true;
    el.textContent = 'Checking…';
    const result = await updater.checkForUpdates();
    el.disabled = false;
    el.textContent = 'Check for updates';
    showUpdateResult(result, true);
  },

  theme: (el) => {
    const t = setTheme(el.dataset.theme);
    render(); // also tells the widgets
    toast(`Theme: ${t.name}`);
  },

  'overlay-settings': () => timer.openOverlaySettings(),
  'notif-settings': () => timer.openNotificationSettings(),

  'quote-freq': (el) => {
    saveSettings({ quotes: el.dataset.value });
    render();
  },

  'test-notify': async (el) => {
    const ok = await sendTestNotification(el.dataset.kind).catch(() => false);
    toast(ok ? 'Sending in 3 seconds…' : 'Allow notifications for UltraHabit in Android settings first.', !ok);
  },

  signout: () =>
    run(async () => {
      await state.store.signOut();
      timer.stop();
      state.user = null;
      state.tasks = [];
      state.habits = [];
      state.habitLogs = [];
      state.board = null;
      state.authError = '';
      location.hash = '#signin';
    }),
};

// Photo chosen on the Create account page: kept until the account exists.
async function onPendingPhoto(input) {
  try {
    state.pendingPhoto = await resizePhoto(input.files[0]);
    state.authError = '';
  } catch (err) {
    state.authError = err.message;
  }
  const keep = readAuthFields();
  render();
  restoreAuthFields(keep);
}

// Photo changed on the Profile page.
async function onPhotoChange(input) {
  const file = input.files[0];
  if (!file) return;
  await run(async () => {
    const dataUrl = await resizePhoto(file);
    toast('Uploading photo…');
    const url = await state.store.setAvatar(dataUrl);
    state.user = { ...state.user, avatar_url: url };
    if (state.board) {
      state.board.profiles = state.board.profiles.map((p) =>
        p.username === state.user.username ? { ...p, avatar_url: url } : p
      );
    }
    toast('Profile photo updated.');
  });
}

function readAuthFields() {
  return ['user', 'pass', 'pass2'].map((id) => [id, document.getElementById(id)?.value || '']);
}
function restoreAuthFields(values) {
  for (const [id, v] of values) {
    const el = document.getElementById(id);
    if (el) el.value = v;
  }
}

async function finishAuth(work, username) {
  const keep = readAuthFields();
  state.authError = '';
  state.busy = true;
  render();
  restoreAuthFields(keep);
  try {
    state.user = await work();
    await loadMine();
    state.busy = false;
    location.hash = '#today';
    render();
    return;
  } catch (err) {
    state.authError = err.message;
  }
  state.busy = false;
  render();
  restoreAuthFields(keep.map(([id, v]) => [id, id === 'user' ? username : v]));
}

function authFail(message) {
  const keep = readAuthFields();
  state.authError = message;
  render();
  restoreAuthFields(keep);
}

const forms = {
  async signin(form) {
    const username = form.username.value.trim().toLowerCase();
    const password = form.password.value;
    if (!username || !password) return authFail('Enter your username and password.');
    await finishAuth(() => state.store.signIn(username, password), username);
  },

  async signup(form) {
    const username = form.username.value.trim().toLowerCase();
    const password = form.password.value;
    if (!/^[a-z0-9_]{3,20}$/.test(username)) {
      return authFail('Username must be 3–20 characters: lowercase letters, numbers or _.');
    }
    if (password.length < 6) return authFail('Password must be at least 6 characters.');
    if (password !== form.password2.value) return authFail("The two passwords don't match.");

    await finishAuth(async () => {
      let user = await state.store.signUp(username, password);
      if (state.pendingPhoto) {
        try {
          user = { ...user, avatar_url: await state.store.setAvatar(state.pendingPhoto) };
        } catch {
          toast("Account created, but the photo didn't upload. Add it again from Profile.", true);
        }
      }
      state.pendingPhoto = null;
      return user;
    }, username);
  },

  async 'add-today'(form) {
    const title = form.title.value.trim();
    if (!title) return;
    await run(async () => state.tasks.push(await state.store.addTask(title, state.today)));
    document.getElementById('newtask')?.focus();
  },

  'roadmap-new'(form) {
    const title = form.title.value.trim();
    if (!title) return;
    state.roadmapId = roadmap.create(title).id;
    render();
    setTimeout(() => document.getElementById('rmstep')?.focus(), 50);
  },
  'roadmap-step'(form) {
    const title = form.title.value.trim();
    if (!title || !state.roadmapId) return;
    roadmap.addStep(state.roadmapId, title, form.date.value || null);
    render();
    setTimeout(() => document.getElementById('rmstep')?.focus(), 50);
  },

  async 'change-password'(form) {
    if (state.pwBusy) return;
    const current = form.current.value;
    const next = form.next.value;
    const say = (text, bad = true) => {
      state.pwMsg = { text, bad };
      render();
    };
    const wait = Math.ceil((pwTries.until - Date.now()) / 1000);
    if (wait > 0) return say(`Too many tries. Wait ${wait} seconds.`);
    if (!current) return say('Enter your current password.');
    if (next.length < PW_MIN) return say(`New password must be at least ${PW_MIN} characters.`);
    if (next.length > PW_MAX) return say(`New password can be at most ${PW_MAX} characters.`);
    if (next !== form.next2.value) return say("The two new passwords don't match.");
    if (next === current) return say('Pick a password different from your current one.');
    state.pwBusy = true;
    state.pwMsg = null;
    render();
    try {
      await state.store.changePassword(current, next);
      pwTries.wrong = 0;
      state.pwBusy = false;
      document.querySelector('[data-form="change-password"]')?.reset();
      say('Password changed. Use the new one next time you sign in.', false);
      toast('Password changed.');
    } catch (err) {
      state.pwBusy = false;
      if (/current password is wrong/i.test(err.message) && ++pwTries.wrong >= 5) {
        pwTries.wrong = 0;
        pwTries.until = Date.now() + 60 * 1000;
      }
      say(err.message);
    }
  },

  'pomo-start'(form) {
    const subject = form.subject.value.trim() || 'Study';
    const other = timer.current();
    if (other && !other.finished && other.taskId !== pomo.ID && !confirm(`This replaces the timer on “${other.title}”.`)) return;
    pomo.begin(subject, state.today);
    ensureNotifications().catch(() => {});
    toast(`Focus ${pomo.LENGTHS.focus} min: ${subject}. Phone away.`);
    render();
  },

  async 'add-habit'(form) {
    const name = form.name.value.trim();
    const target = Math.round(Number(form.target.value));
    const unit = form.unit.value.trim();
    if (!name) return;
    if (!(target >= 1 && target <= 100)) {
      toast('Daily goal should be between 1 and 100.', true);
      return;
    }
    await run(async () => {
      await addHabit(name, target, unit);
      toast(`Added ${name}.`);
    });
  },

  async 'add-future'(form) {
    const title = form.title.value.trim();
    const date = form.date.value;
    if (!title || !date) return;
    if (date <= state.today) {
      toast('Pick a date after today. For today, add it on the Today tab.', true);
      return;
    }
    await run(async () => {
      state.tasks.push(await state.store.addTask(title, date));
      toast(`Scheduled for ${D.longDate(date)}.`);
    });
    document.getElementById('ftask')?.focus();
  },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.dataset.act === 'toggle' || el.dataset.act === 'setting') return;
  const fn = actions[el.dataset.act];
  if (fn) {
    e.preventDefault();
    fn(el);
  }
});

document.addEventListener('change', (e) => {
  if (e.target.matches('[data-act="toggle"]')) actions.toggle(e.target);
  if (e.target.matches('[data-act="setting"]')) {
    saveSettings({ [e.target.dataset.key]: e.target.checked });
    render();
  }
  if (e.target.matches('[data-act="reels-on"]')) reels.set({ on: e.target.checked }).then(fillReels);
  if (e.target.matches('[data-act="reels-leave"]')) reels.set({ leave: e.target.checked }).then(fillReels);
  if (e.target.matches('[data-act="namaz-city"]') && e.target.value) {
    const c = namaz.CITIES.find((x) => x[0] === e.target.value);
    if (c) {
      const m = namaz.methodForCity(c[0]);
      namaz.update({ lat: c[1], lng: c[2], place: c[0], ...m });
      toast(`${c[0]}: ${namaz.METHODS[m.method].name}${m.asr === 'hanafi' ? ', Hanafi Asr' : ''}. You can change it below.`);
    }
    if (notificationsAvailable()) ensureNotifications().catch(() => {});
    render();
  }
  if (e.target.matches('[data-act="namaz-method"]')) {
    namaz.update({ method: e.target.value });
    render();
  }
  if (e.target.matches('[data-act="namaz-alerts"]')) {
    namaz.update({ alerts: e.target.checked });
    if (e.target.checked && notificationsAvailable()) ensureNotifications().catch(() => {});
    render();
  }
  if (e.target.matches('[data-act="namaz-nudge"]')) {
    namaz.update({ nudge: e.target.checked });
    render();
  }
  if (e.target.matches('[data-act="gym-time"]')) {
    gym.setRemindAt(e.target.value);
    syncWidget(); // re-plans the reminders
    toast(`Workout reminder at ${e.target.value}.`);
  }
  if (e.target.matches('[data-act="photo-pending"]')) onPendingPhoto(e.target);
  if (e.target.matches('[data-act="photo-change"]')) onPhotoChange(e.target);
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  forms[form.dataset.form]?.(form);
});

window.addEventListener('hashchange', async () => {
  const r = route();
  if (r !== 'settings') state.pwMsg = null;
  render();
  window.scrollTo(0, 0);
  if (state.user && (r === 'rank' || r === 'profile')) {
    await loadBoard();
    if (route() === r) render();
  }
});

// Pick up a new day (and changes made on other devices) when the app comes back.
async function refresh() {
  if (!state.user) return;
  const now = D.today();
  const dayChanged = now !== state.today;
  state.today = now;
  try {
    await loadMine();
  } catch {
    /* offline: keep what we have */
  }
  if (dayChanged || document.visibilityState === 'visible') render();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh().then(timerButtonsPressed);
  if (document.visibilityState === 'visible' && route() === 'settings') {
    fillUnlock();
    fillReels();
    reels.phone().then((ph) => {
      if (ph?.reels && document.getElementById('reels-sheet')) {
        document.getElementById('reels-sheet').remove();
        toast('Reels counter is on ✓');
      }
    });
  }
});
setInterval(() => {
  if (D.today() !== state.today) refresh();
}, 60 * 1000);

// Namaz countdowns tick every second; when a prayer time arrives, the screen redraws.
setInterval(() => {
  const els = document.querySelectorAll('[data-namaz-until]');
  if (!els.length) return;
  const now = Date.now();
  let passed = false;
  els.forEach((el) => {
    const t = Number(el.dataset.namazUntil);
    if (t <= now) passed = true;
    else el.textContent = namaz.until(new Date(t), new Date(now));
  });
  if (passed && state.user && document.visibilityState === 'visible') render();
}, 1000);

// "Done ✓" / "In 1 hour" on a note reminder, or a tap that opens the note.
function noteAction(actionId, extra) {
  const n = notes.get(extra.id);
  if (!n) return;
  if (actionId === 'done') {
    if (!extra.nudge) notes.reminderDone(n.id);
    toast(`Done: ${notes.titleOf(n)} ✓`);
    if (state.user) render();
    return;
  }
  if (actionId === 'later') {
    snoozeNote(`⏰ ${notes.titleOf(n)}`, notes.preview(n) || 'Your priority note', extra, 60);
    toast("We'll remind you again in an hour.");
    return;
  }
  if (state.user) openNote(n.id);
}

// "Prayed ✓" / "In 10 min" on a Namaz alert.
onNotificationAction(({ actionId, extra }) => {
  if (extra?.kind === 'note') return noteAction(actionId, extra);
  if (extra?.kind !== 'namaz') return;
  const i = Number(extra.prayer) || 0;
  const day = extra.day || state.today;
  const name = namaz.prayersFor(day)[i]?.name || namaz.PRAYERS[i];
  if (actionId === 'prayed') {
    namaz.setPrayed(day, i, true);
    toast(`${name} prayed. May Allah accept it. 🤲`);
  } else if (actionId === 'snooze') {
    snoozeNamaz(`🕌 ${name} · reminder`, `Allah is always watching you. Time to pray ${name}.`, extra, 10);
    toast(`We'll remind you about ${name} in 10 minutes.`);
  }
  if (state.user) {
    if (location.hash !== '#namaz') location.hash = '#namaz';
    else render();
  }
});

// ───────────────────────── online / offline ─────────────────────────

function showConnection() {
  const pending = state.store.pending?.() || 0;
  const offline = navigator.onLine === false;
  // Saving in the background is silent; only being offline is worth a note.
  if (offline) {
    $banner.textContent =
      pending
        ? `You're offline. ${pending} change${pending === 1 ? ' is' : 's are'} saved on this phone and will sync when you're back online.`
        : "You're offline. Everything still works and is saved on this device. It syncs when you're back online.";
  }
  $banner.hidden = !offline;
}

function watchConnection() {
  state.store.onSync(({ refused }) => {
    showConnection();
    if (refused) {
      toast("Some offline changes weren't allowed and were undone.", true);
      refresh();
    }
  });
  window.addEventListener('offline', showConnection);
  window.addEventListener('online', async () => {
    showConnection();
    await state.store.flush();
    await refresh();
    if (state.user && ['rank', 'profile'].includes(route())) {
      await loadBoard().catch(() => {});
      render();
    }
  });
  showConnection();
}

// ───────────────────────── task timer ─────────────────────────

// "How long?" sheet for a task.
function showTimerSheet(task) {
  document.getElementById('timer-sheet')?.remove();
  let minutes = 25;
  const sheet = document.createElement('div');
  sheet.id = 'timer-sheet';
  sheet.className = 'sheet-backdrop';
  const other = timer.current() && timer.current().taskId !== task.id ? timer.current() : null;
  sheet.innerHTML = `
    <div class="sheet glass timer-sheet" role="dialog" aria-modal="true" aria-labelledby="timer-title">
      <span class="timer-sheet-icon" aria-hidden="true">${icon.timer}</span>
      <h2 id="timer-title">Focus timer</h2>
      <p class="timer-sheet-task">${esc(task.title)}</p>
      <div class="timer-dial">
        <button type="button" class="step" data-min="-5" aria-label="5 minutes less">${icon.minus}</button>
        <output aria-live="polite"><b></b><small>min</small></output>
        <button type="button" class="step plus" data-min="5" aria-label="5 minutes more">${icon.plusSm}</button>
      </div>
      <div class="timer-presets">
        ${timer.PRESETS.map((m) => `<button type="button" class="chip-btn" data-preset="${m}">${m}m</button>`).join('')}
      </div>
      <p class="sheet-foot">${
        timer.hasNotification()
          ? 'The countdown also shows in your notifications, and you get a ping when time is up.'
          : 'The countdown shows at the top of the app. Keep UltraHabit open to get the ping when time is up.'
      }${other ? `<br>This replaces the timer on “${esc(other.title)}”.` : ''}</p>
      <div class="sheet-actions">
        <button class="btn primary block" data-timer="start">${icon.play}Start</button>
        <button class="btn secondary block" data-timer="cancel">Cancel</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const out = sheet.querySelector('output b');
  const show = () => {
    out.textContent = minutes;
    sheet.querySelectorAll('[data-preset]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.preset) === minutes)));
    sheet.querySelector('[data-min="-5"]').disabled = minutes <= 5;
  };
  show();
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  sheet.addEventListener('click', async (e) => {
    if (e.target === sheet) return close();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.min) minutes = Math.min(240, Math.max(5, minutes + Number(b.dataset.min)));
    if (b.dataset.preset) minutes = Number(b.dataset.preset);
    if (b.dataset.min || b.dataset.preset) return show();
    if (b.dataset.timer === 'cancel') return close();
    if (b.dataset.timer === 'start') {
      close();
      const canNotify = timer.hasNotification() ? await ensureNotifications().catch(() => false) : true;
      timer.start(task, minutes);
      if (!canNotify) toast('Timer set. Allow notifications for UltraHabit to see it outside the app.', true);
      else toast(`Timer set: ${minutes} min. You've got this.`);
      if (timer.hasNotification()) setTimeout(checkTimerOutside, 1500);
    }
  });
}

// After a timer starts on Android: is it really showing outside the app? If something
// blocks it, say what and offer the button that fixes it.
async function checkTimerOutside() {
  const h = await timer.health();
  if (!h || !h.running) return;
  if (!h.notifications || !h.channel) {
    return showFixSheet(
      'Turn on timer notifications',
      h.notifications
        ? 'The "Focus timer" notifications for UltraHabit are switched off on this phone, so the countdown can\'t show outside the app.'
        : "Notifications for UltraHabit are switched off on this phone, so the countdown can't show outside the app.",
      'Open notification settings',
      timer.openNotificationSettings
    );
  }
  if (!h.shown) {
    toast(`The timer notification didn't start${h.error ? ` (${h.error})` : ''}. Send this to support.`, true);
    return;
  }
  offerOverlay();
}

function showFixSheet(title, text, button, action) {
  document.getElementById('fix-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.id = 'fix-sheet';
  sheet.className = 'sheet-backdrop';
  sheet.innerHTML = `
    <div class="sheet glass" role="dialog" aria-modal="true" aria-labelledby="fix-title">
      <span class="timer-sheet-icon" aria-hidden="true">${icon.bell}</span>
      <h2 id="fix-title">${esc(title)}</h2>
      <p class="sheet-notes">${esc(text)}</p>
      <div class="sheet-actions">
        <button class="btn primary block" data-fix="go">${esc(button)}</button>
        <button class="btn secondary block" data-fix="later">Not now</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fix]');
    if (e.target === sheet || b?.dataset.fix === 'later') return close();
    if (b?.dataset.fix === 'go') {
      close();
      action();
    }
  });
}

// Once: ask to allow "Display over other apps", so the island shows outside UltraHabit too.
async function offerOverlay() {
  if (await timer.overlayAllowed()) return;
  try {
    if (localStorage.getItem('ultrahabit-overlay-asked')) return;
    localStorage.setItem('ultrahabit-overlay-asked', '1');
  } catch {}
  showOverlaySheet();
}

function showOverlaySheet() {
  document.getElementById('overlay-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.id = 'overlay-sheet';
  sheet.className = 'sheet-backdrop';
  sheet.innerHTML = `
    <div class="sheet glass" role="dialog" aria-modal="true" aria-labelledby="overlay-title">
      <span class="timer-sheet-icon" aria-hidden="true">${icon.timer}</span>
      <h2 id="overlay-title">Timer island everywhere</h2>
      <p class="sheet-notes">Keep the countdown around your selfie camera while you use other apps.</p>
      <p class="sheet-notes">On the next screen, find UltraHabit and turn on <b>Allow display over other apps</b>, then come back.</p>
      <div class="sheet-actions">
        <button class="btn primary block" data-ov="allow">Allow</button>
        <button class="btn secondary block" data-ov="later">Not now</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ov]');
    if (e.target === sheet || b?.dataset.ov === 'later') return close();
    if (b?.dataset.ov === 'allow') {
      close();
      timer.openOverlaySettings();
    }
  });
}

// The black island at the top of the screen while a timer runs. Tap it to open it.
const island = (() => {
  const $el = document.getElementById('island');
  let open = false;
  const R = 15;
  const C = 2 * Math.PI * R;
  // Full ring at the start, empties as time runs out. p = how much time has gone.
  const ring = (p) =>
    `<svg class="island-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="${R}" class="track"/><circle cx="18" cy="18" r="${R}" class="fill" stroke-dasharray="${C}" stroke-dashoffset="${C * p}"/></svg>`;

  // Inside the app the timer shows as a chip on its task (or card); the island only opens
  // when you tap that chip or when time is up. Outside the app Android shows it.
  function draw() {
    const t = timer.current();
    if (!t || !state.user || !open) {
      if (!$el.hidden) {
        $el.classList.add('leaving');
        setTimeout(() => {
          $el.hidden = true;
          $el.classList.remove('leaving', 'open', 'ended');
          $el.innerHTML = '';
        }, 320);
      }
      open = false;
      return;
    }
    const ended = t.finished;
    const paused = timer.isPaused();
    const left = timer.remaining();
    const time = ended ? "Time's up" : timer.format(left);
    $el.classList.toggle('open', open);
    $el.classList.toggle('ended', ended);
    $el.classList.toggle('paused', paused);
    $el.classList.toggle('urgent', !ended && !paused && left <= timer.URGENT);
    if ($el.hidden) {
      $el.hidden = false;
      $el.classList.remove('leaving');
    }
    // Only the numbers change every second; the rest is redrawn when something happens.
    const key = `${open}|${ended}|${paused}|${t.taskId}|${t.title}`;
    if ($el.dataset.key === key) {
      $el.querySelector('.island-time').textContent = time;
      $el.querySelector('.island-ring .fill')?.setAttribute('stroke-dashoffset', String(C * timer.progress()));
      return;
    }
    $el.dataset.key = key;
    $el.innerHTML = open
      ? `<div class="island-head">
           ${ring(timer.progress())}
           <div class="island-info"><span class="island-label">${t.taskId === GYM_REST ? (ended ? 'Rest over' : paused ? 'Paused' : 'Rest') : t.taskId === pomo.ID ? (ended ? 'Tap Done for the next part' : paused ? 'Paused' : 'Pomodoro') : ended ? 'Did you finish it?' : paused ? 'Paused' : 'Focus'}</span><span class="island-task">${esc(t.title)}</span></div>
           <button class="island-x" data-island="close" aria-label="Make the timer small">${icon.close}</button>
         </div>
         <div class="island-time big" role="timer">${time}</div>
         <div class="island-actions">
           ${
             ended
               ? `<button class="island-btn" data-island="more">+5 min</button>
                  <button class="island-btn" data-island="stop">Not yet</button>`
               : `<button class="island-btn round" data-island="${paused ? 'resume' : 'pause'}" aria-label="${paused ? 'Resume' : 'Pause'}">${paused ? icon.play : icon.pause}</button>
                  <button class="island-btn" data-island="more">+5 min</button>
                  <button class="island-btn" data-island="stop">Stop</button>`
           }
           <button class="island-btn done" data-island="done">${icon.check}Done</button>
         </div>`
      : `<button class="island-pill" data-island="open" aria-label="Timer for ${esc(t.title)}: ${time}">
           ${ring(timer.progress())}<span class="island-time">${time}</span>
         </button>`;
  }

  $el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-island]');
    if (!b) return;
    const t = timer.current();
    const what = b.dataset.island;
    if (what === 'open') open = true;
    if (what === 'close') {
      open = false;
      return draw();
    }
    if (what === 'pause') timer.pause();
    if (what === 'resume') timer.resume();
    if (what === 'more') timer.addMinutes(5);
    if (what === 'stop') {
      open = false;
      timer.stop();
      toast('Timer stopped.');
    }
    if (what === 'done' && t) {
      open = false;
      await finishTimedTask(t.taskId);
    }
    draw();
  });

  // On Android phones with a selfie camera hole at the top, the island sits around it.
  async function findCamera() {
    const spot = await timer.cameraSpot();
    $el.classList.toggle('at-camera', !!spot.found);
    if (spot.found) {
      $el.style.setProperty('--cam-x', `${spot.x}px`);
      $el.style.setProperty('--cam-y', `${spot.y}px`);
      $el.style.setProperty('--cam-h', `${spot.h}px`);
    }
  }
  findCamera();
  window.addEventListener('resize', () => setTimeout(findCamera, 300));

  return {
    draw,
    expand(v) {
      open = v;
      draw();
    },
  };
})();

// Ticks the task the timer was for.
async function finishTimedTask(taskId) {
  // Pomodoro: Done starts the next phase (break or focus).
  if (taskId === pomo.ID) {
    const was = pomo.next(state.today);
    toast(was === 'focus' ? 'Focus done. Take a break, stand up, drink water.' : 'Break over. Back to focus.');
    return;
  }
  // Gym rest timer: nothing to tick.
  if (taskId === GYM_REST) {
    timer.forget(taskId);
    return;
  }
  timer.forget(taskId);
  const task = state.tasks.find((x) => x.id === taskId);
  if (!task) return;
  if (!task.done) {
    await run(() => setDone(task, true));
    toast(`Done: ${task.title}`);
  }
}

// Buttons pressed in the Android notification while the app was in the background.
async function timerButtonsPressed() {
  await timer.syncFromNative();
  const { action, taskId } = await timer.readNotificationButtons();
  if (action === 'done' && taskId && state.user) await finishTimedTask(taskId);
  for (const id of await priority.donePressed()) {
    const pinnedTask = state.user && state.tasks.find((t) => t.id === id);
    if (!pinnedTask || pinnedTask.done) continue;
    if (pinnedTask.due_date < state.today) await carryPriority(); // finishing needs it in today
    await run(() => setDone(state.tasks.find((t) => t.id === id), true));
    toast(`Done: ${pinnedTask.title}`);
  }
  island.draw();
}

timer.onChange((event) => {
  island.draw();
  if (event === 'tick') {
    // Just the little countdown on the task, no full redraw.
    const ring = document.querySelector('[data-pomo-ring]');
    if (ring && timer.current()?.taskId === pomo.ID) {
      ring.querySelector('.pomo-time').textContent = timer.format(timer.remaining());
      ring.querySelector('.fill').setAttribute('stroke-dashoffset', (POMO_C * (1 - timer.progress())).toFixed(1));
    }
    const chip = document.querySelector('[data-timer-chip]');
    if (chip) {
      chip.lastElementChild.textContent = timer.format(timer.remaining());
      chip.classList.toggle('urgent', timer.isUrgent());
    }
    return;
  }
  if (event === 'finished') {
    const id = timer.current()?.taskId;
    if (id === GYM_REST) {
      toast('Rest over. Next set!');
      timer.forget(id);
    } else if (id === pomo.ID) {
      island.expand(true);
      toast(pomo.state()?.phase === 'focus' ? 'Focus round done! Tap Done to start your break.' : 'Break over. Tap Done to focus again.');
    } else {
      island.expand(true);
      toast("Time's up! Did you finish it?");
    }
  }
  if (state.user) render();
});

// ───────────────────────── start ─────────────────────────

// ───────────────────────── app updates ─────────────────────────

// "Last check: 2 min ago · newest is 1.26.0 · you're up to date", shown in Settings.
function updateCheckLine() {
  const c = updater.lastUpdateCheck();
  if (!c) return 'Last check: not yet';
  const mins = Math.round((Date.now() - c.at) / 60000);
  const when = mins < 1 ? 'just now' : `${mins} min ago`;
  if (c.kind === 'offline') return `Last check: ${when} · couldn't reach the update file (${c.error || 'offline'})`;
  const newest = c.latest ? ` · newest is ${c.latest}` : '';
  if (c.kind === 'none') return `Last check: ${when}${newest} · you're up to date`;
  if (c.kind === 'web' && !c.ready) return `Last check: ${when}${newest} · update found but couldn't download (${c.error || 'error'})`;
  return `Last check: ${when}${newest} · update found`;
}

function showUpdateCheckLine() {
  const el = document.getElementById('update-last');
  if (el) el.textContent = updateCheckLine();
}

// What to tell the user after a check. `manual` = they tapped "Check for updates".
// Any update found pops up a card with an Update button, every time the app is opened.
function showUpdateResult(result, manual = false) {
  showUpdateCheckLine();
  if (result.kind === 'apk') return showUpdateSheet(result.apk);
  if (result.kind === 'web') {
    if (result.ready) return showUpdateSheet({ ...result.web, screens: true, bundleId: result.bundleId });
    if (manual) toast("An update is out, but it couldn't download. Try again later.", true);
    return;
  }
  if (!manual) return;
  toast(result.kind === 'offline' ? `Couldn't check: ${result.error || 'are you online?'}` : "You're on the latest version.", result.kind === 'offline');
}

// A home-screen widget was tapped: go to its screen ("note-new" starts a note).
async function followWidgetTap() {
  const r = await openedRoute();
  if (!r || !state.user) return;
  if (r === 'note-new') return actions['note-new']();
  if (r === 'notes') state.noteId = null;
  if (location.hash !== '#' + r) location.hash = '#' + r;
  else render();
}

// "What's new": once after an update, a short brief of what came with it.
const SEEN_KEY = 'ultrahabit-seen-version';
function showWhatsNew() {
  if (!state.user) return;
  let seen;
  try {
    seen = localStorage.getItem(SEEN_KEY);
    localStorage.setItem(SEEN_KEY, WEB_VERSION);
  } catch {
    return;
  }
  if (seen === WEB_VERSION) return;
  // everything new since the version seen last (or just this one)
  const versions = Object.keys(NEWS)
    .filter((v) => updater.compareVersions(v, WEB_VERSION) <= 0 && (!seen || updater.compareVersions(v, seen) > 0))
    .sort((a, b) => updater.compareVersions(b, a));
  const items = versions.flatMap((v) => NEWS[v]).slice(0, 6);
  if (!items.length) return;
  const sheet = document.createElement('div');
  sheet.id = 'whatsnew-sheet';
  sheet.className = 'sheet-backdrop';
  sheet.innerHTML = `
    <div class="sheet glass whatsnew" role="dialog" aria-modal="true" aria-labelledby="wn-title">
      <p class="wn-ver">UPDATED TO ${esc(WEB_VERSION)}</p>
      <h2 id="wn-title">What's new</h2>
      <ul class="wn-list">${items
        .map(([ic, title, text]) => `<li><span class="wn-ic" aria-hidden="true">${esc(ic)}</span><span><b>${esc(title)}</b><small>${esc(text)}</small></span></li>`)
        .join('')}</ul>
      <div class="sheet-actions">
        ${NEWS[WEB_VERSION]?.some(([, t]) => t === 'Notes') ? '<button class="btn secondary block" data-wn="notes">Open Notes</button>' : ''}
        <button class="btn primary block" data-wn="ok">Got it</button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wn]');
    if (e.target === sheet || b) close();
    if (b?.dataset.wn === 'notes') location.hash = '#notes';
  });
}

function whatsNewWhenFree() {
  if (document.querySelector('.streak-intro, .splash:not(.done), #update-sheet')) return void setTimeout(whatsNewWhenFree, 800);
  showWhatsNew();
}

// "Update available" card for a new APK.
function showUpdateSheet(apk) {
  document.getElementById('update-sheet')?.remove();
  const sheet = document.createElement('div');
  sheet.id = 'update-sheet';
  sheet.className = 'sheet-backdrop';
  sheet.innerHTML = `
    <div class="sheet glass" role="dialog" aria-modal="true" aria-labelledby="update-title">
      <img src="icons/icon-192.png" alt="" width="56" height="56" class="sheet-logo">
      <h2 id="update-title">Update available</h2>
      <p class="sheet-version">UltraHabit ${esc(apk.version || '')}</p>
      ${apk.notes ? `<p class="sheet-notes">${esc(apk.notes)}</p>` : ''}
      <div class="sheet-bar" hidden><i></i></div>
      <p class="sheet-status" aria-live="polite"></p>
      <div class="sheet-actions">
        <button class="btn primary block" data-update="now">Update now</button>
        <button class="btn secondary block" data-update="later">Later</button>
      </div>
      <p class="sheet-foot">${apk.screens ? 'Takes a second. ' : ''}Your tasks, habits and points stay as they are.</p>
    </div>`;
  document.body.appendChild(sheet);
  const status = sheet.querySelector('.sheet-status');
  const bar = sheet.querySelector('.sheet-bar');
  const now = sheet.querySelector('[data-update="now"]');
  const close = () => {
    sheet.classList.add('closing');
    setTimeout(() => sheet.remove(), 280);
  };
  sheet.querySelector('[data-update="later"]').addEventListener('click', close);
  sheet.addEventListener('click', (e) => e.target === sheet && close());
  now.addEventListener('click', async () => {
    now.disabled = true;
    now.textContent = 'Downloading…';
    status.textContent = '';
    bar.hidden = false;
    if (apk.screens) {
      // New screens are already downloaded: switch to them now (the app reloads).
      now.textContent = 'Updating…';
      try {
        await updater.applyWebUpdate(apk.bundleId);
      } catch {
        now.disabled = false;
        now.textContent = 'Update now';
        status.textContent = "Couldn't switch now. It will be used next time you open UltraHabit.";
      }
      return;
    }
    try {
      await updater.installApk(apk, (pct) => {
        bar.firstElementChild.style.width = pct + '%';
        now.textContent = `Downloading ${pct}%`;
      });
      now.textContent = 'Tap Install on the next screen';
      status.textContent = 'Android will ask "Do you want to update this app?". Tap Install.';
    } catch (err) {
      now.disabled = false;
      now.textContent = 'Update now';
      bar.hidden = true;
      status.textContent =
        err?.code === 'NEEDS_PERMISSION'
          ? 'Turn on "Allow from this source" for UltraHabit on the screen that opened, come back, then tap Update now again.'
          : err?.message || 'Download failed. Try again.';
    }
  });
}

// Checks for updates every time UltraHabit is opened or brought back (at most once a minute),
// and pops up the Update card when there is one.
let lastUpdateCheck = 0;
async function checkUpdatesNow() {
  if (!updater.updatesAvailable() || Date.now() - lastUpdateCheck < 60 * 1000) return;
  if (document.getElementById('update-sheet')) return; // already showing
  if (document.querySelector('.streak-intro, .splash')) return void setTimeout(checkUpdatesNow, 700); // after the intro
  lastUpdateCheck = Date.now();
  let result;
  try {
    result = await updater.checkForUpdates();
  } catch (err) {
    result = { kind: 'offline', error: err?.message || String(err) };
  }
  if (result.kind === 'offline') lastUpdateCheck = 0; // try again next time the app is opened
  showUpdateResult(result);
}

async function startUpdates() {
  if (!updater.updatesAvailable()) return;
  updater.watchInBackground(true, currentTheme().hex); // update news, whatever the reminder switches say
  const v = await updater.installedVersion();
  state.versionLabel = `${v.native || ''}${v.web !== v.native ? ` · screens ${v.web}` : ''}`;
  setTimeout(checkUpdatesNow, 1200); // just after the loading screen
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkUpdatesNow();
  });
}

// ───────────────────────── loading screen ─────────────────────────

const splashShownAt = Date.now();
(function fillSplashQuote() {
  const box = document.getElementById('splash-quote');
  if (!box) return;
  const q = randomQuote();
  // The opening mark hangs outside the line, so the words line up (css .hang).
  box.querySelector('blockquote').innerHTML = `<span class="hang">“</span>${esc(q.text)}”`;
  box.querySelector('figcaption').textContent = `— ${q.author}`;
  box.hidden = false;
})();

// Fades the loading screen out, after at least a moment so it doesn't just flash.
function hideSplash() {
  const el = document.getElementById('splash');
  if (!el || el.classList.contains('done')) return;
  const wait = Math.max(0, 1400 - (Date.now() - splashShownAt));
  setTimeout(() => {
    el.classList.add('done');
    setTimeout(() => el.remove(), 600);
  }, wait);
}

// ───────────────────────── streak intro ─────────────────────────

// After the app opens: a big flame, your streak counting up and the week lighting up,
// then it pops away into the app. Tap to skip. Only when you have a streak.
function showStreakIntro() {
  const streak = state.user ? mySummary().streak : 0;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!streak || reduced) return false;

  const days = new Map(scoreDays(countsFromTasks(state.tasks), state.today).map((x) => [x.d, x]));
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = D.addDays(state.today, -i);
    const ok = (days.get(d)?.done || 0) >= RULES.streakMinDone;
    week.push(`<li class="${ok ? 'on' : i === 0 ? 'now' : 'off'}" style="--k:${6 - i}"><span>${esc(D.weekdayShort(d).charAt(0))}</span><i>${ok ? icon.flame : ''}</i></li>`);
  }
  const need = Math.max(0, RULES.streakMinDone - (days.get(state.today)?.done || 0));
  const line = need ? `Finish ${need} more today to keep it alive` : 'Today already counts. Keep going';

  const el = document.createElement('div');
  el.className = 'streak-intro';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', `${streak}-day streak`);
  el.innerHTML = `
    <div class="intro-inner">
      <div class="intro-flame" aria-hidden="true">
        <span class="intro-glow"></span>
        <svg viewBox="0 0 24 24"><defs><linearGradient id="fl-intro" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#f97316"/><stop offset="0.55" stop-color="#f5b97a"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs>
          <path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-2 0-4-2-6-1 4-4 6-4 11 0 4 3 8 7 8z" fill="url(#fl-intro)"/>
          <path class="flame-inner" d="M12 21c2 0 3.5-1.5 3.5-3.6 0-2-1.4-3-2-4.6-.6 1-1.2 1.5-2.2 1.5 0-1 0-2-1-3-.6 2-2 3-2 5.6 0 2.4 1.7 4.1 3.7 4.1z" fill="#fff7d6"/>
        </svg>
      </div>
      <p class="intro-num"><b class="streak-num" style="--to:${streak}">${streak}</b></p>
      <p class="intro-label">day${streak === 1 ? '' : 's'} in a row</p>
      <ol class="streak-week intro-week" aria-hidden="true">${week.join('')}</ol>
      <p class="intro-note">${esc(line)}</p>
    </div>
    <p class="intro-skip">Tap to continue</p>`;
  document.body.appendChild(el);

  let gone = false;
  const pop = () => {
    if (gone) return;
    gone = true;
    el.classList.add('pop');
    // the app underneath grows into place as the intro pops away
    document.querySelector('.app')?.animate(
      [{ transform: 'scale(0.94)', opacity: 0.4 }, { transform: 'none', opacity: 1 }],
      { duration: 520, easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)' }
    );
    setTimeout(() => el.remove(), 560);
  };
  el.addEventListener('click', pop);
  setTimeout(pop, 2600);
  return true;
}

async function start() {
  updater.markReady(); // this version of the screens loaded fine
  try {
    state.store = await createStore();
  } catch (err) {
    $view.innerHTML = `<p class="empty">Couldn't load the app: ${esc(err.message)}</p>`;
    hideSplash();
    return;
  }

  if (state.store.mode === 'demo') {
    $banner.hidden = false;
    $banner.textContent =
      'Demo mode: accounts and tasks are saved in this browser only. Add your Supabase keys in js/config.js to go online.';
  } else {
    watchConnection();
  }

  try {
    state.user = await state.store.currentUser();
    if (state.user) await loadMine();
  } catch (err) {
    state.user = null;
    toast(err.message, true);
  }
  render();
  if (showStreakIntro()) {
    // the intro covers the screen now, so the loading screen can go straight away
    document.getElementById('splash')?.remove();
  } else {
    hideSplash();
  }
  startUpdates();
  setTimeout(whatsNewWhenFree, 1600);
  // The phone turned the reels counter off (some do after updates or cleaning): back on, if allowed.
  if (reels.wanted()) reels.phone().then((ph) => ph && !ph.reels && ph.canWriteSecure && reels.turnOn());
  followWidgetTap();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && followWidgetTap());
  timer.resumeOnLaunch().then(timerButtonsPressed);
  if (timer.isRunning() && timer.hasNotification()) setTimeout(checkTimerOutside, 3500);
  if (state.user) {
    // Also feeds the Rank widget, so load it whatever screen is open.
    await loadBoard();
    render();
  }
}

start();

// The offline cache is for the website. Inside the Android app the screens are already on the
// phone, and a cache there could keep showing old screens after an update, so it's removed.
if (window.Capacitor?.isNativePlatform?.()) {
  navigator.serviceWorker?.getRegistrations?.().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
  window.caches?.keys?.().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
} else if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
