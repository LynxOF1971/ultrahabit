// Sends today's progress to the Android home-screen widget.
// Does nothing on the website or iPhone (no native widget there).
let plugin;
let last = '';

function getPlugin() {
  if (plugin !== undefined) return plugin;
  const C = window.Capacitor;
  plugin = C?.isNativePlatform?.() && C.getPlatform?.() === 'android'
    ? (C.registerPlugin ? C.registerPlugin('DaylineWidget') : C.Plugins?.DaylineWidget) || null
    : null;
  return plugin;
}

export function updateWidget(summary) {
  const p = getPlugin();
  if (!p) return;
  const data = JSON.stringify(summary);
  if (data === last) return; // nothing changed
  last = data;
  p.update({ data }).catch(() => {});
}

// The screen a home-screen widget tap asked for ("notes", "note-new", "gym", …), once; or null.
export async function openedRoute() {
  const p = getPlugin();
  if (!p?.opened) return null;
  try {
    return (await p.opened()).route || null;
  } catch {
    return null;
  }
}
