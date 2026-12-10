// Reels counter (Settings). The counting happens on the phone (ReelsWatch.java), an
// accessibility service the user switches on in Android's settings. Website: not available.
let plugin;
function native() {
  if (plugin !== undefined) return plugin;
  const C = window.Capacitor;
  plugin = C?.isNativePlatform?.() && C.getPlatform?.() === 'android' ? (C.registerPlugin ? C.registerPlugin('Reels') : C.Plugins?.Reels) || null : null;
  return plugin;
}

export const available = () => !!native();

// { enabled, on, count, limit, leave } or null on the website.
export async function status() {
  const p = native();
  if (!p) return null;
  try {
    return await p.status();
  } catch {
    return null;
  }
}

export const set = (patch) => native()?.set(patch).catch(() => {});
export const openSettings = () => native()?.openSettings().catch(() => {});
export const openAppInfo = () => native()?.openAppInfo().catch(() => {});

// What Android lets UltraHabit do (Settings → Unlock everything), or null on the website.
export async function phone() {
  const p = native();
  if (!p?.phone) return null;
  try {
    return await p.phone();
  } catch {
    return null;
  }
}

// Switches the counter on by itself, if the app was given that once from a computer. → true/false
export async function turnOn() {
  const p = native();
  if (!p?.turnOn) return false;
  try {
    const ok = (await p.turnOn()).done;
    if (ok) wanted(true);
    return ok;
  } catch {
    return false;
  }
}

export const fix = (what) => native()?.fix({ what }).catch(() => {});

// Remembers that the counter should be on, so it can be switched back on after the phone
// turned it off (only possible with the computer permission).
export function wanted(v) {
  try {
    if (v === undefined) return localStorage.getItem('ultrahabit-reels-wanted') === '1';
    localStorage.setItem('ultrahabit-reels-wanted', v ? '1' : '0');
  } catch {}
  return v;
}

export const ADB = 'adb shell pm grant app.dayline.tasks android.permission.WRITE_SECURE_SETTINGS';
