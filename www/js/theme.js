// Theme colour (Settings → Theme). Changes the app's main colour: buttons, ticks,
// progress, glows, the timer and the Android widgets.
//
// Red, orange and amber are left out on purpose: they mean streaks, the last minutes
// of a timer, paused timers and things that are late, so they must stay different.
//
//   hex   the colour itself      soft  lighter, for hovers and highlights
//   deep  darker, for gradients  ink   text and icons on top of the colour
//   hi    end of the graph line and the "today" dot
export const THEMES = [
  { id: 'lime', name: 'Lime', hex: '#b8f35a', soft: '#d4fa8f', deep: '#9fdc3e', ink: '#0d1a00', hi: '#f4f87a', tint: '92, 120, 22' },
  { id: 'mint', name: 'Mint', hex: '#5ee6a8', soft: '#9af2c9', deep: '#34c98a', ink: '#022015', hi: '#c6fbe2', tint: '22, 110, 74' },
  { id: 'sky', name: 'Sky', hex: '#6cb8ff', soft: '#a6d4ff', deep: '#3d97f0', ink: '#021a33', hi: '#cfe8ff', tint: '24, 78, 140' },
  { id: 'lavender', name: 'Lavender', hex: '#b9a4ff', soft: '#d6caff', deep: '#9479f5', ink: '#170d3d', hi: '#e6deff', tint: '78, 56, 150' },
  { id: 'pink', name: 'Pink', hex: '#ff9ed2', soft: '#ffc4e4', deep: '#f574b9', ink: '#33071f', hi: '#ffdcef', tint: '140, 40, 96' },
  { id: 'pearl', name: 'Pearl', hex: '#e9eeec', soft: '#ffffff', deep: '#c5cdca', ink: '#0b0f0d', hi: '#ffffff', tint: '90, 98, 95' },
];

const KEY = 'ultrahabit-theme';
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');

export const DEFAULT = 'pearl';
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES.find((t) => t.id === DEFAULT);

// Version 1.33 starts everyone on Pearl once more (1.30 did it the first time).
// After that, a colour picked in Settings stays.
try {
  if (!localStorage.getItem(KEY + '-pearl-2')) {
    localStorage.setItem(KEY, DEFAULT);
    localStorage.removeItem(KEY + '-vars');
    localStorage.setItem(KEY + '-pearl-1', '1');
    localStorage.setItem(KEY + '-pearl-2', '1');
  }
} catch {}

export function currentTheme() {
  try {
    return themeById(localStorage.getItem(KEY));
  } catch {
    return themeById(DEFAULT);
  }
}

// The CSS variables for a theme (see :root in css/style.css).
export function themeVars(t) {
  return {
    '--green': t.hex,
    '--green-soft': t.soft,
    '--green-deep': t.deep,
    '--on-green': t.ink,
    '--accent-rgb': rgb(t.hex),
    '--accent-tint': t.tint,
    '--accent-hi': t.hi,
  };
}

export function applyTheme(t = currentTheme()) {
  const vars = themeVars(t);
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
  document.documentElement.dataset.theme = t.id;
  try {
    // read by the tiny script in index.html, so the loading screen is already in colour
    localStorage.setItem(KEY + '-vars', JSON.stringify(vars));
  } catch {}
}

export function setTheme(id) {
  const t = themeById(id);
  try {
    localStorage.setItem(KEY, t.id);
  } catch {}
  applyTheme(t);
  return t;
}
