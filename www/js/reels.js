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
