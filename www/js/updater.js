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
  plugins =
    config.UPDATES_URL && C?.isNativePlatform?.() && C.getPlatform?.() === 'android' && C.registerPlugin
      ? { app: C.registerPlugin('AppUpdate'), live: C.registerPlugin('CapacitorUpdater') }
      : null;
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
  let latest;
  try {
    const res = await fetch(`${config.UPDATES_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (res.status === 404 || res.status === 400) return { kind: 'none' }; // nothing published yet
    if (!res.ok) return { kind: 'offline' };
    latest = await res.json();
  } catch {
    return { kind: 'offline' };
  }

  const result = decide(latest, await installedVersion());
  if (result.kind !== 'web') return result;

  const { web } = result;
  try {
    const { bundles = [] } = await p.live.list();
    let bundle = bundles.find((b) => b.version === web.version && b.status !== 'error');
    if (!bundle) {
      bundle = await p.live.download({ url: web.url, version: web.version, ...(web.checksum ? { checksum: web.checksum } : {}) });
    }
    await p.live.next({ id: bundle.id });
    return { kind: 'web', web, ready: true, bundleId: bundle.id };
  } catch {
    return { kind: 'web', web, ready: false };
  }
}

// Lets Android check for new versions while the app is closed and post
// "Update available" (UpdateWatch.java). Off when notifications are switched off.
export function watchInBackground(enabled, color) {
  const p = getPlugins();
  if (!p) return;
  p.app.watch({ enabled, url: config.UPDATES_URL, files: RELEASES, color }).catch(() => {});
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
