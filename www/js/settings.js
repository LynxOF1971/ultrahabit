// Per-device settings, kept on this phone or browser.
const KEY = 'dayline-settings';

export const DEFAULT_SETTINGS = {
  notifications: true, // master switch
  morning: true, // 07:00 "write down today's tasks"
  hourly: true, // one pending task every hour, 08:00–22:00
  night: true, // 23:01 red "N tasks remaining"
  quotes: 'off', // 'off' | 'once' (09:30) | 'three' (09:30, 14:30, 19:30)
};

export function getSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch) {
  const next = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: the change lasts until the app closes */
  }
  return next;
}
