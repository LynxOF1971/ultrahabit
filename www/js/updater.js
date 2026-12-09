// App updates for the Android app (DayLine Ultra). Does nothing on the website.
//
// The app reads updates.json from the website (config.UPDATES_URL, on GitHub Pages):
// {
//   "apk": { "versionCode": 20, "version": "1.20.0", "url": ".../releases/download/v1.20.0/UltraHabit.apk", "notes": "..." },
//   "web": { "version": "1.20.1", "url": ".../releases/download/web-1.20.1/web.zip", "checksum": "<sha256>", "minNative": 20, "notes": "..." }
// }
// Files come from the repo's GitHub Releases. scripts/release.mjs writes and publishes it.
//
//   • web: new screens and features. Downloaded quietly in the background and used
//     the next time the app is opened. No reinstall. (Capgo updater plugin, manual mode)
//   • apk: a new app (widgets, notifications, permissions). The app shows
//     "Update available"; one tap downloads it and Android asks to Install.
import { config } from './config.js';
import { WEB_VERSION } from './version.js';

export const RELEASES = config.UPDATE_FILES;
const ours = (url) => typeof url === 'string' && !!RELEASES && url.startsWith(RELEASES);

let plugins;
function getPlugins() {
  if (plugins !== undefined) return plugins;
  const C = window.Capacitor;
  // Inside the app Capacitor puts plugins on Capacitor.Plugins (registerPlugin only exists with @capacitor/core).
  const get = (name) => (C.registerPlugin ? C.registerPlugin(name) : C.Plugins?.[name]) || null;
  const app = config.UPDATES_URL && C?.isNativePlatform?.() && C.getPlatform?.() === 'android' ? get('AppUpdate') : null;
  const live = app ? get('CapacitorUpdater') : null;
  plugins = app && live ? { app, live } : null;
  return plugins;
}

export const updatesAvailable = () => !!getPlugins();

// "1.10.2" vs "1.9.0" → 1
export function compareVersions(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

// Must run soon after start: tells the live updater this version of the screens works.
// If a broken update never gets this far, the app goes back to the previous version by itself.
export function markReady() {
  getPlugins()?.live.notifyAppReady().catch(() => {});
}

export async function installedVersion() {
  const p = getPlugins();
  const native = p ? await p.app.info().catch(() => null) : null;
  return { web: WEB_VERSION, native: native?.versionName || null, code: native?.versionCode || 0 };
}

// Decides what to do with a latest.json. Pure, so it can be tested.
export function decide(latest, installed) {
  if (!latest) return { kind: 'none' };
  const apk = latest.apk;
  if (apk && ours(apk.url) && Number(apk.versionCode) > installed.code) return { kind: 'apk', apk };
  const web = latest.web;
  if (web && ours(web.url) && compareVersions(web.version, installed.web) > 0 && (Number(web.minNative) || 0) <= installed.code) {
    return { kind: 'web', web };
  }
  return { kind: 'none' };
}

// Checks for updates. A screen update is downloaded and set to load next time.
// Returns { kind: 'apk', apk } | { kind: 'web', web, ready } | { kind: 'none' } | { kind: 'offline' }
export async function checkForUpdates() {
  const p = getPlugins();
  if (!p) return { kind: 'none' };
  const result = await check(p);
  lastCheck = { at: Date.now(), ...result };
  return result;
}

// What the last check found, for Settings: { at, kind, latest, installed, error }
let lastCheck = null;
export const lastUpdateCheck = () => lastCheck;

// Reads updates.json: with Android's own downloader first, the web page's fetch as a backup.
async function readLatest(p) {
  const url = `${config.UPDATES_URL}?t=${Date.now()}`;
  let nativeError;
  try {
    const { text } = await p.app.latest({ url });
    return JSON.parse(text);
  } catch (err) {
    nativeError = err?.message || String(err); // older APKs don't have latest()
  }
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    throw new Error(`${err?.message || err}${nativeError ? ` (app: ${nativeError})` : ''}`);
  }
}

async function check(p) {
  let latest;
  try {
    latest = await readLatest(p);
  } catch (err) {
    return { kind: 'offline', error: err.message };
  }
  const installed = await installedVersion();
  const info = { latest: latest?.apk?.version || latest?.web?.version || null, installed: installed.native || installed.web };
  const result = { ...decide(latest, installed), ...info };
  if (result.kind !== 'web') return result;

  const { web } = result;
  try {
    const { bundles = [] } = await p.live.list();
    let bundle = bundles.find((b) => b.version === web.version && b.status !== 'error');
    if (!bundle) {
      bundle = await p.live.download({ url: web.url, version: web.version, ...(web.checksum ? { checksum: web.checksum } : {}) });
    }
    await p.live.next({ id: bundle.id });
    return { ...result, ready: true, bundleId: bundle.id };
  } catch (err) {
    return { ...result, ready: false, error: err?.message || String(err) };
  }
}

// Lets Android check for new versions while the app is closed and post
// "Update available" with a short brief of what's new (UpdateWatch.java).
export function watchInBackground(enabled, color) {
  const p = getPlugins();
  if (!p) return;
  p.app.watch({ enabled, url: config.UPDATES_URL, files: RELEASES, color, web: WEB_VERSION }).catch(() => {});
}

// Switches to a downloaded screens update right now (the app reloads into it).
export async function applyWebUpdate(bundleId) {
  const p = getPlugins();
  if (!p || !bundleId) throw new Error('Update not available.');
  await p.live.set({ id: bundleId });
}

// Downloads the APK and opens Android's installer. onProgress(percent) while downloading.
export async function installApk(apk, onProgress) {
  const p = getPlugins();
  if (!p || !ours(apk.url)) throw new Error('Update not available.');
  const handle = await p.app.addListener('progress', (e) => onProgress?.(e.percent));
  try {
    await p.app.install({ url: apk.url });
  } finally {
    handle?.remove?.();
  }
}
