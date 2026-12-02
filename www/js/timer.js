// Focus timer: set a timer on a task and get it done before it runs out.
//
// One timer at a time. It's saved on this device, so it keeps counting when the app is
// closed. Inside the app it shows as a black "island" at the top of the screen.
// In the Android app it also shows as a live countdown notification (a status-bar chip
// on Android 16+), and "Time's up" pops up at the end, even with the app closed.
// See FocusTimer.java.

import { currentTheme } from './theme.js';

const KEY = 'ultrahabit.timer';
export const PRESETS = [5, 10, 15, 25, 45, 60];
export const URGENT = 2 * 60 * 1000; // under 2 minutes left, the timer turns orange

// { taskId, title, duration (ms), endAt (ms) | null while paused, left (ms, while paused), finished }
let timer = load();
const listeners = new Set();
let ticker = null;

function load() {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) || 'null');
    return t && t.taskId ? t : null;
  } catch {
    return null;
  }
}

function save() {
  try {
    timer ? localStorage.setItem(KEY, JSON.stringify(timer)) : localStorage.removeItem(KEY);
  } catch {}
}

let plugin;
function native() {
  if (plugin !== undefined) return plugin;
  const C = window.Capacitor;
  // Inside the app Capacitor puts plugins on Capacitor.Plugins (registerPlugin only exists with @capacitor/core).
  plugin = C?.isNativePlatform?.() && C.getPlatform?.() === 'android' ? (C.registerPlugin ? C.registerPlugin('FocusTimer') : C.Plugins?.FocusTimer) || null : null;
  return plugin;
}
export const hasNotification = () => !!native();

// "Display over other apps" (Android): lets the island show outside UltraHabit.
export async function overlayAllowed() {
  const p = native();
  if (!p) return false;
  try {
    return (await p.overlayStatus()).allowed;
  } catch {
    return false;
  }
}
export const openOverlaySettings = () => native()?.openOverlaySettings().catch(() => {});
export const openNotificationSettings = () => native()?.openNotificationSettings().catch(() => {});

// What's stopping the timer from showing outside the app (Android). null on the website.
// { notifications, channel, service, shown, overlay, running, error, android, phone }
export async function health() {
  const p = native();
  if (!p) return null;
  try {
    return await p.health();
  } catch {
    return null;
  }
}

// Where the selfie camera hole is (Android app only): { found, x, y, w, h } in CSS pixels.
export async function cameraSpot() {
  const p = native();
  if (!p) return { found: false };
  try {
    return await p.cutout();
  } catch {
    return { found: false };
  }
}

function emit(event) {
  for (const fn of listeners) fn(event, timer);
}
export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const current = () => timer;
export const isRunning = () => !!timer && !timer.finished && !!timer.endAt;
export const isPaused = () => !!timer && !timer.finished && !timer.endAt;
export const isUrgent = () => isRunning() && remaining() <= URGENT;

// Milliseconds left (never below 0).
export function remaining(now = Date.now()) {
  if (!timer) return 0;
  if (timer.finished) return 0;
  return Math.max(0, timer.endAt ? timer.endAt - now : timer.left);
}

// 0 → 1, how much of the time has gone.
export function progress(now = Date.now()) {
  if (!timer) return 0;
  return timer.duration ? Math.min(1, 1 - remaining(now) / timer.duration) : 1;
}

// "4:05", "24:31", "1:02:00"
export function format(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

function showNative() {
  const p = native();
  if (!p || !timer) return;
  if (timer.endAt && !timer.finished) {
    p.start({ taskId: timer.taskId, title: timer.title, endAt: timer.endAt, duration: timer.duration, color: currentTheme().hex }).catch(() => {});
  } else {
    p.stop().catch(() => {});
  }
}

function tick() {
  if (!timer || timer.finished || !timer.endAt) return stopTicking();
  if (Date.now() >= timer.endAt) {
    timer.finished = true;
    save();
    stopTicking();
    try {
      navigator.vibrate?.([250, 150, 250, 150, 400]);
    } catch {}
    emit('finished');
    return;
  }
  emit('tick');
}
function startTicking() {
  if (!ticker) ticker = setInterval(tick, 1000);
  tick();
}
function stopTicking() {
  clearInterval(ticker);
  ticker = null;
}

export function start(task, minutes) {
  const duration = Math.round(minutes * 60 * 1000);
  timer = { taskId: task.id, title: task.title, duration, endAt: Date.now() + duration, left: 0, finished: false };
  save();
  showNative();
  startTicking();
  emit('start');
}

export function pause() {
  if (!isRunning()) return;
  timer.left = remaining();
  timer.endAt = null;
  save();
  showNative();
  stopTicking();
  emit('pause');
}

export function resume() {
  if (!isPaused()) return;
  timer.endAt = Date.now() + timer.left;
  timer.left = 0;
  save();
  showNative();
  startTicking();
  emit('resume');
}

// Adds time; also brings a finished timer back.
export function addMinutes(n) {
  if (!timer) return;
  const ms = n * 60 * 1000;
  if (timer.finished) {
    timer.finished = false;
    timer.endAt = Date.now() + ms;
    timer.duration = ms;
  } else if (timer.endAt) {
    timer.endAt += ms;
    timer.duration += ms;
  } else {
    timer.left += ms;
    timer.duration += ms;
  }
  save();
  showNative();
  if (timer.endAt) startTicking();
  emit('add');
}

export function stop() {
  if (!timer) return;
  timer = null;
  save();
  stopTicking();
  native()?.stop().catch(() => {});
  emit('stop');
}

// The task changed outside the timer (ticked off, renamed, deleted).
export function forget(taskId) {
  if (timer?.taskId === taskId) stop();
}

// Buttons pressed in the Android notification while the app was closed.
// Resolves { action: 'done' | 'stop' | null, taskId }.
export async function readNotificationButtons() {
  const p = native();
  if (!p) return { action: null };
  try {
    const s = await p.status();
    if (s.action === 'stop' && timer?.taskId === s.actionTask) {
      timer = null;
      save();
      stopTicking();
      emit('stop');
    }
    return { action: s.action || null, taskId: s.actionTask || null };
  } catch {
    return { action: null };
  }
}

// Picks the clock back up after the app was closed.
export function resumeOnLaunch() {
  if (!timer) return;
  if (timer.endAt && !timer.finished) {
    showNative(); // the phone may have restarted
    startTicking();
  }
  emit('load');
}
