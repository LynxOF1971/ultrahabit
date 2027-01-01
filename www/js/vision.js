// Vision board (from UltraVision): dreams and their steps as stickers on a phone wallpaper.
// Each sticker shows the step you're on now; tick it and the board moves on.
// A dream is either the board's own, or one of your Roadmaps (g.rm): then its steps and
// progress come from that roadmap, so ticking in either place moves both.
//
// The drawing (js/vision/render.js) and the sticker/quote data (js/vision/data.js) are
// UltraVision's, unchanged but for paths and the font name. This file is the editor, built
// from UltraHabit's own cards, buttons and sheets.
//
// mount(host) draws the editor into #uv-root on the #vision screen. Everything it adds is
// data-keep, so app.js re-renders (morph) leave it alone. sync() runs on every app render:
// it pulls in roadmap changes and, in the Android app with the Vision plugin, keeps the
// wallpaper up to date.

import { renderBoard, hitTest, fontsReady, THEMES, STYLE_NAMES, SAFE_TOP } from './vision/render.js';
import { LIBRARY, TEMPLATES, TREND, COLORS, quoteFor, dayNumber } from './vision/data.js';
import * as roadmap from './roadmap.js';
import { morph } from './morph.js';
import { config } from './config.js';

const KEY = 'ultrahabit-vision';
const SIZES = ['auto', '1080x2400', '1080x2340', '1080x1920', '1170x2532', '1440x3200', 'screen', '2560x1664', '2880x1864', '3024x1964', '3456x2234', '2560x1600', '4480x2520', '1920x1080', '1920x1200', '1366x768', '2560x1440', '2880x1800', '3840x2160'];
const STYLES = Object.keys(STYLE_NAMES), LIB_IDS = new Set(LIBRARY.map((l) => l.id));
const IMG_KEY = (k) => typeof k === 'string' && ((/^lib:[a-z]+$/.test(k) && LIB_IDS.has(k.slice(4))) || /^up:[\w-]{4,40}$/.test(k));

const cap = () => window.Capacitor;
const inApp = () => Boolean(cap()?.isNativePlatform?.());
// The Vision plugin arrives with the next APK; until then the app works like the website.
const native = () => (inApp() && cap().Plugins?.Vision) || null;

let toast = (m) => console.log(m);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Math.random().toString(36).slice(2, 10);
const ic = (body, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const icon = {
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  pen: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 16),
  road: ic('<path d="M4 21c4-4 0-8 4-11s8-2 8-7M14 21c2-3 6-4 6-8"/>', 14),
  up: ic('<path d="M6 15l6-6 6 6"/>', 16),
  x: ic('<path d="M6 6l12 12M18 6L6 18"/>', 16),
  down: ic('<path d="M12 4v12M6 11l6 6 6-6M5 21h14"/>'),
  share: ic('<path d="M12 3v13M7 8l5-5 5 5M5 14v6h14v-6"/>'),
  wand: ic('<path d="M4 20L15 9M14 4v3M19 9h-3M17.5 5.5l-2 2"/>'),
};

// ───────── state ─────────

function goalFrom(t, z = 0) {
  return { id: uid(), name: t.name, style: t.style, color: t.color, steps: [...t.steps], done: 0, imgs: [...(t.imgs || [])].map((k) => (k && !k.includes(':') ? 'lib:' + k : k)), date: t.date || '', x: 0.5, y: 0.4, s: 1, r: 0, z };
}
function defaultState() {
  const st = {
    v: 1, theme: 'night', size: 'auto', target: 'lock', live: false, lockPreview: true, sample: true,
    quote: { on: true, lang: 'en', x: 0.5, y: 0.5, s: 1, r: -3, z: 0 },
    year: { on: true, text: String(new Date().getFullYear() + (new Date().getMonth() > 9 ? 1 : 0)), y: 0.3 },
    goals: TEMPLATES.slice(0, 4).map(goalFrom),
  };
  st.goals[0].done = 1;
  return st;
}
const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
// Everything from storage or a backup file passes through here.
function clean(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.goals)) throw new Error('Not a vision board');
  const q = o.quote || {};
  return {
    v: 1, theme: Object.hasOwn(THEMES, String(o.theme)) ? o.theme : 'night', size: SIZES.includes(o.size) ? o.size : 'auto',
    alt: o.alt && typeof o.alt === 'object' ? Object.fromEntries(Object.entries(o.alt).filter(([k, v]) => /^[\w-]{1,20}$/.test(k) && Array.isArray(v)).slice(0, 40).map(([k, v]) => [k, v.slice(0, 4).map((n) => num(n, -180, 180, 0))])) : null,
    target: ['both', 'lock', 'home'].includes(o.target) ? o.target : 'lock', live: !!o.live, lockPreview: o.lockPreview !== false, sample: !!o.sample,
    quote: { on: q.on !== false, lang: ['en', 'bn', 'mix'].includes(q.lang) ? q.lang : 'en', x: num(q.x, 0, 1, 0.5), y: num(q.y, 0, 1, 0.5), s: num(q.s, 0.15, 2.5, 1), r: num(q.r, -180, 180, 0), z: num(q.z, -1e6, 1e6, 0) },
    year: { on: o.year?.on !== false, text: str(o.year?.text, 14, '2027'), y: num(o.year?.y, 0, 1, 0.3) },
    goals: o.goals.slice(0, 30).map((g, i) => {
      const rawImgs = Array.isArray(g.imgs) ? g.imgs : [];
      const pairs = (Array.isArray(g.steps) ? g.steps : []).slice(0, 31).map((s, k) => [str(s, 100), rawImgs[k]]).filter(([s]) => s.trim());
      const steps = pairs.map((p) => p[0]);
      const rm = typeof g.rm === 'string' && /^[a-z0-9]{4,40}$/.test(g.rm) ? g.rm : undefined;
      const rmImgs = rm && g.rmImgs && typeof g.rmImgs === 'object' ? Object.fromEntries(Object.entries(g.rmImgs).filter(([k, v]) => /^[a-z0-9]{1,40}$/.test(k) && IMG_KEY(v)).slice(0, 40)) : undefined;
      return {
        id: str(g.id, 20) || uid(), name: str(g.name, 80, 'My dream') || 'My dream', style: STYLES.includes(g.style) ? g.style : 'banner',
        color: /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : '#d62828', steps: steps.length ? steps : ['First step'],
        done: num(g.done, 0, steps.length || 1, 0) | 0, date: /^\d{4}-\d{2}-\d{2}$/.test(g.date) ? g.date : '',
        imgs: pairs.map((p) => (IMG_KEY(p[1]) ? p[1] : '')),
        x: num(g.x, 0, 1, 0.5), y: num(g.y, 0, 1, 0.5), s: num(g.s, 0.15, 2.5, 1), r: num(g.r, -180, 180, 0), z: num(g.z, -1e6, 1e6, i),
        ...(rm ? { rm, rmImgs: rmImgs || {} } : {}),
      };
    }),
  };
}
let st;
try {
  st = clean(JSON.parse(localStorage.getItem(KEY)));
} catch {
  st = defaultState();
}
let saveT;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch {
      toast('Storage is full. Download a backup, then remove some photos.', true);
    }
    pushNative();
  }, 300);
}

// ───────── roadmaps as dreams ─────────

// A linked dream's steps are its roadmap's steps, then the target itself (the last sticker).
// Stickers are kept per step id (rmImgs), so reordering the roadmap keeps them right.
function linkSteps(g, r) {
  g.name = r.title;
  g.steps = [...r.steps.map((s) => s.title), r.title];
  g.imgs = [...r.steps.map((s) => g.rmImgs[s.id] || ''), g.rmImgs.goal || ''];
  const at = roadmap.position(r);
  g.done = at >= r.steps.length ? g.steps.length : at;
}
// Pull in what changed in Roadmaps. A deleted roadmap leaves its dream on the board as a normal one.
function syncRoadmaps() {
  let changed = false;
  for (const g of st.goals) {
    if (!g.rm) continue;
    const before = JSON.stringify([g.name, g.steps, g.imgs, g.done]);
    const r = roadmap.get(g.rm);
    if (!r) {
      delete g.rm;
      delete g.rmImgs;
      changed = true;
      continue;
    }
    linkSteps(g, r);
    if (JSON.stringify([g.name, g.steps, g.imgs, g.done]) !== before) changed = true;
  }
  return changed;
}
// Guess a sticker for a roadmap's target from its words ("Buy a car" → car).
function guessSticker(title) {
  const words = title.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2);
  const hit = LIBRARY.find((l) => words.some((w) => l.name.toLowerCase().split(/\W+/).some((n) => n.length > 2 && (n.startsWith(w) || w.startsWith(n)))));
  return hit ? hit.key : 'lib:trophy';
}

// ───────── layout (from UltraVision) ─────────

// Auto layout from the real sticker sizes: masonry columns below the clock, scaled to fit.
function arrange(s = st, W = 1080, H = 2400) {
  const items = [...(s.quote.on ? [s.quote] : []), ...s.goals];
  if (!items.length) return;
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = Math.round((360 * H) / W);
  const probe = structuredClone(s);
  [...(probe.quote.on ? [probe.quote] : []), ...probe.goals].forEach((p, i) => Object.assign(p, { x: 0.5, y: 0, s: 1, r: 0, z: i }));
  const hs = new Map(renderBoard(c.getContext('2d'), c.width, c.height, probe, { images, quote: quoteFor(s.quote.lang, dayNumber()) }).map((hh) => [hh.id, hh.h / c.height]));
  const { cols, top, bottom, yearY } = slots(s, W, H), gap = 0.012;
  const ids = items.map((p) => (p === s.quote ? 'quote' : p.id)), col = cols.map(() => 0), where = [];
  ids.forEach((id) => {
    const k = col.indexOf(Math.min(...col));
    where.push([k, col[k]]);
    col[k] += (hs.get(id) || 0.2) + gap;
  });
  const k = Math.min(1, (bottom - top) / Math.max(...col));
  items.forEach((p, i) => {
    const [cl, y] = where[i];
    Object.assign(p, { x: cols[cl], y: top + y * k, s: k, r: [-3, 2, 3, -2, 2, -3][i % 6], z: i });
  });
  if (s.year.on) s.year.y = yearY;
}
// Sticker columns and free area: 2 columns under the phone clock, 4–5 across a computer screen.
function slots(s, W, H) {
  const land = W > H, n = land ? Math.max(3, Math.round((W / H) * 2.6)) : 2, t = land ? 0.05 : SAFE_TOP;
  return { cols: Array.from({ length: n }, (_, i) => 0.5 + ((i - (n - 1) / 2) * 0.94) / n), top: t + (s.year.on ? (land ? 0.09 : 0.06) : 0.02), bottom: land ? 0.9 : 0.95, yearY: t - 0.01 };
}
// Phone and computer keep their own layouts: switching size swaps in the other one.
function swapLayout() {
  const all = [...st.goals, st.quote], key = (p) => (p === st.quote ? 'quote' : p.id), prev = st.alt;
  st.alt = Object.fromEntries([...all.map((p) => [key(p), [p.x, p.y, p.s, p.r]]), ['year', [st.year.y]]]);
  if (prev && all.every((p) => prev[key(p)])) {
    all.forEach((p) => ([p.x, p.y, p.s, p.r] = prev[key(p)]));
    if (prev.year) st.year.y = prev.year[0];
  } else arrange(st, ...exportSize());
}
// Put a new sticker where it covers the least; if every spot is crowded, tidy the whole board.
function placeNew(g) {
  const [W, H] = exportSize(), c = document.createElement('canvas');
  c.width = 360;
  c.height = Math.round((360 * H) / W);
  const others = renderBoard(c.getContext('2d'), c.width, c.height, st, { images, quote })
    .filter((b) => b.id !== g.id)
    .map((b) => ({ x0: (b.x - (b.w * b.s) / 2) / c.width, x1: (b.x + (b.w * b.s) / 2) / c.width, y0: b.y / c.height, y1: (b.y + b.h * b.s) / c.height }));
  const k = Math.min(1, ...st.goals.filter((x) => x !== g).map((x) => x.s || 1), st.quote.s || 1);
  const me = renderBoard(c.getContext('2d'), c.width, c.height, { ...st, quote: { ...st.quote, on: false }, year: { on: false }, goals: [{ ...g, x: 0.5, y: 0, s: 1, r: 0 }] }, { images }).at(-1);
  const w = (me.w * k) / c.width, hh = (me.h * k) / c.height, { cols, top, bottom } = slots(st, W, H);
  const xs = [...cols, ...cols.slice(1).map((x, i) => (x + cols[i]) / 2)];
  let best = null;
  for (let y = top; y + hh <= bottom + 0.01; y += 0.01)
    for (const x of xs) {
      let cover = 0;
      for (const o of others) cover += Math.max(0, Math.min(x + w / 2, o.x1) - Math.max(x - w / 2, o.x0)) * Math.max(0, Math.min(y + hh, o.y1) - Math.max(y, o.y0));
      if (!best || cover < best.cover) best = { x, y, cover };
    }
  if (!best || best.cover > w * hh * 0.25) {
    arrange(st, W, H);
    return true;
  }
  Object.assign(g, { x: best.x, y: best.y, s: k, r: [-3, 2, 3, -2][st.goals.length % 4] });
  return false;
}

// ───────── images: library stickers, and your photos in IndexedDB ─────────

const images = new Map();
let dbP;
const db = () =>
  (dbP ||= new Promise((res, rej) => {
    const r = indexedDB.open('ultrahabit-vision', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('imgs');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
const idb = async (mode, fn) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction('imgs', mode), q = fn(t.objectStore('imgs'));
    t.oncomplete = () => res(q?.result);
    t.onerror = () => rej(t.error);
  });
};
const loadImg = (src, isPhoto) =>
  new Promise((res) => {
    const i = new Image();
    i.onload = () => {
      i.isPhoto = isPhoto;
      res(i);
    };
    i.onerror = () => res(null);
    i.src = src;
  });
async function ensureImages() {
  const keys = new Set(st.goals.flatMap((g) => g.imgs).filter(Boolean));
  await Promise.all(
    [...keys]
      .filter((k) => !images.has(k))
      .map(async (k) => {
        let img = null;
        if (k.startsWith('lib:')) {
          const l = LIBRARY.find((x) => x.key === k);
          if (l) img = await loadImg(l.src, l.photo);
        } else {
          const rec = await idb('readonly', (s) => s.get(k)).catch(() => null);
          if (rec?.blob) img = await loadImg(URL.createObjectURL(rec.blob), rec.photo);
        }
        images.set(k, img);
      })
  );
}
const thumbSrc = (k) => images.get(k)?.src || LIBRARY.find((x) => x.key === k)?.src || '';

// Your photo → sticker. A see-through PNG gets a white outline; a normal photo a photo border.
async function addUpload(file) {
  const bmp = await createImageBitmap(file), max = 900, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), hgt = Math.round(bmp.height * k);
  const c = new OffscreenCanvas(w, hgt), x = c.getContext('2d');
  x.drawImage(bmp, 0, 0, w, hgt);
  const a = x.getImageData(0, 0, w, hgt).data;
  let clear = 0;
  for (let i = 3; i < a.length; i += 4 * 97) if (a[i] < 200) clear++;
  const transparent = clear > (a.length / 4 / 97) * 0.04;
  let blob;
  if (transparent) {
    const R = Math.round(Math.max(w, hgt) * 0.025) + 4, o = new OffscreenCanvas(w + R * 2, hgt + R * 2), ox = o.getContext('2d');
    const sil = new OffscreenCanvas(w, hgt), sx = sil.getContext('2d');
    sx.drawImage(c, 0, 0);
    sx.globalCompositeOperation = 'source-in';
    sx.fillStyle = '#fff';
    sx.fillRect(0, 0, w, hgt);
    for (let t = 0; t < 32; t++) {
      const an = (t / 32) * Math.PI * 2;
      ox.drawImage(sil, R + Math.cos(an) * R, R + Math.sin(an) * R);
    }
    ox.drawImage(c, R, R);
    blob = await o.convertToBlob({ type: 'image/png' });
  } else blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  const key = 'up:' + uid() + uid();
  await idb('readwrite', (s) => s.put({ blob, photo: !transparent }, key));
  images.set(key, await loadImg(URL.createObjectURL(blob), !transparent));
  return key;
}
// Drop photos no dream uses any more.
async function gcUploads() {
  const used = new Set(st.goals.flatMap((g) => [...g.imgs, ...Object.values(g.rmImgs || {})]));
  const keys = await idb('readonly', (s) => s.getAllKeys()).catch(() => []);
  for (const k of keys || []) if (!used.has(k)) await idb('readwrite', (s) => s.delete(k));
}

// ───────── fonts: loaded the first time the board is drawn ─────────

let fontsP;
function loadFonts() {
  if (!fontsP) {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'vision/fonts.css' });
    fontsP = new Promise((res) => {
      link.onload = link.onerror = res;
      document.head.appendChild(link);
    }).then(fontsReady);
  }
  return fontsP;
}

// ───────── sizes ─────────

let nativeSize = null; // [w, h] of this phone's screen, from the Vision plugin
function exportSize() {
  if (nativeSize) return nativeSize;
  if (st.size === 'screen') {
    const d = Math.min(2, devicePixelRatio || 1), a = Math.round(Math.max(screen.width, screen.height) * d), b = Math.round(Math.min(screen.width, screen.height) * d), k = Math.min(1, 3840 / a);
    return [Math.round(a * k), Math.round(b * k)];
  }
  if (st.size !== 'auto') return st.size.split('x').map(Number);
  const d = Math.min(3, devicePixelRatio || 1), a = Math.round(Math.min(screen.width, screen.height) * d), b = Math.round(Math.max(screen.width, screen.height) * d);
  return a >= 600 && b / a > 1.6 && b / a < 2.4 ? [Math.min(a, 1440), Math.round((Math.min(a, 1440) * b) / a)] : [1080, 2400];
}

// ───────── the editor ─────────

let root = null, cv = null, cx = null; // the mounted editor, its preview canvas
let hits = [], selected = null, showSafe = false, quote = quoteFor(st.quote.lang, dayNumber());
let tab = 'dreams';
const $ = (s) => root.querySelector(s);
const item = (id) => (id === 'quote' ? st.quote : st.goals.find((g) => g.id === id));

function sizeCanvas() {
  if (!cv?.isConnected) return;
  const [W, H] = exportSize();
  root.classList.toggle('land', W > H);
  const box = cv.parentElement.getBoundingClientRect();
  const cssH = Math.min(W > H ? 1e4 : box.height || 560, ((box.width || 300) * H) / W), cssW = (cssH * W) / H, d = Math.min(2, devicePixelRatio || 1);
  cv.style.width = cssW + 'px';
  cv.style.height = cssH + 'px';
  cv.width = Math.round(cssW * d);
  cv.height = Math.round(cssH * d);
}
let raf = 0;
function draw() {
  if (!cv?.isConnected) return;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    hits = renderBoard(cx, cv.width, cv.height, st, { images, quote, selected, showSafe, lockPreview: st.lockPreview, cpu: true });
  });
}
async function refresh() {
  await ensureImages();
  draw();
  renderPanel();
  renderSel();
}

export async function mount(host, opts = {}) {
  if (opts.toast) toast = opts.toast;
  if (!host) return;
  if (host.querySelector('.uv')) {
    // already there (an app re-render): only catch up with roadmap changes, so typing isn't interrupted
    if (syncRoadmaps()) {
      save();
      refresh();
    }
    return;
  }
  host.insertAdjacentHTML(
    'beforeend',
    `<div class="uv" data-keep>
      <div class="uv-stage">
        <div class="uv-phone"><canvas class="uv-cv" aria-label="Wallpaper preview. Tap a sticker, then drag it."></canvas></div>
        <div class="uv-sel glass" hidden>
          <b class="uv-sel-name"></b>
          <label class="uv-range"><span>Size</span><input type="range" min="30" max="250" data-uv-range="s"></label>
          <label class="uv-range"><span>Turn</span><input type="range" min="-45" max="45" data-uv-range="r"></label>
          <div class="uv-sel-btns"><button type="button" class="chip-btn" data-uv="sel-edit">${icon.pen}Edit</button><button type="button" class="chip-btn" data-uv="sel-done">Done</button></div>
        </div>
        <p class="uv-hint">Tap a sticker, then drag it · pinch to resize · twist to turn · double-tap to edit</p>
      </div>
      <div class="seg uv-tabs" role="tablist" aria-label="Vision board">
        <button type="button" role="tab" data-uv="tab" data-tab="dreams">Dreams</button>
        <button type="button" role="tab" data-uv="tab" data-tab="style">Style</button>
        <button type="button" role="tab" data-uv="tab" data-tab="save">Save</button>
      </div>
      <div class="uv-panel"></div>
    </div>`
  );
  root = host.querySelector('.uv');
  cv = $('.uv-cv');
  // CPU canvas: some Android GPUs corrupt canvas textures after the big wallpaper renders
  cx = cv.getContext('2d', { willReadFrequently: true });
  bindCanvas();
  root.addEventListener('click', onClick);
  root.addEventListener('input', onInput);
  root.addEventListener('change', onChange);
  const V = native();
  if (V && !nativeSize) {
    try {
      const { w, h } = await V.screenSize();
      if (w > 0 && h > 0) nativeSize = [Math.min(w, h), Math.max(w, h)];
    } catch {}
  }
  await loadFonts();
  syncRoadmaps();
  if (st.sample) {
    await ensureImages();
    arrange(st, ...exportSize());
  }
  sizeCanvas();
  await refresh();
  pushNative();
}

addEventListener('resize', () => {
  sizeCanvas();
  draw();
});
document.addEventListener('visibilitychange', () => !document.hidden && draw());
// A new day brings a new quote.
setInterval(() => {
  const q = quoteFor(st.quote.lang, dayNumber());
  if (q.t !== quote.t) {
    quote = q;
    pushNative();
  }
  draw();
}, 30000);

// Drag, pinch (resize), twist (rotate); wheel on a computer. A finger on the empty board scrolls the page.
function bindCanvas() {
  const pts = new Map();
  let gesture = null, moved = false, lastTap = 0, tipShown = false, prevSel = null;
  const canvasPt = (e) => {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height];
  };
  cv.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length > 1 && selected) return e.preventDefault();
      // a sticker must be selected (tap) before it drags, so scrolling past the board never moves stickers
      const t = e.touches[0], r = cv.getBoundingClientRect();
      const id = hitTest(hits, ((t.clientX - r.left) * cv.width) / r.width, ((t.clientY - r.top) * cv.height) / r.height);
      if (id && id === prevSel) e.preventDefault();
    },
    { passive: false }
  );
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, canvasPt(e));
    moved = false;
    if (pts.size === 1) {
      prevSel = selected;
      const [px, py] = canvasPt(e), id = hitTest(hits, px, py), firstTouch = e.pointerType === 'touch' && id && id !== selected;
      selected = id;
      if (firstTouch) {
        gesture = null;
        if (!tipShown) {
          tipShown = true;
          toast('Selected. Now drag it, or pinch to resize.');
        }
      } else if (id) {
        const p = item(id);
        p.z = Math.max(st.quote.z, ...st.goals.map((g) => g.z)) + 1;
        gesture = { id, ox: p.x - px / cv.width, oy: p.y - py / cv.height };
        showSafe = true;
      } else gesture = null;
      const now = Date.now();
      if (id && id !== 'quote' && now - lastTap < 320) editSheet(id);
      lastTap = now;
    } else if (pts.size === 2 && selected) {
      const [a, b] = [...pts.values()], p = item(selected);
      gesture = { id: selected, pinch: true, d0: Math.hypot(b[0] - a[0], b[1] - a[1]), a0: Math.atan2(b[1] - a[1], b[0] - a[0]), s0: p.s || 1, r0: p.r || 0 };
    }
    draw();
    renderSel();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, canvasPt(e));
    if (!gesture) return;
    moved = true;
    const p = item(gesture.id);
    if (!p) return;
    if (gesture.pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      p.s = Math.min(2.5, Math.max(0.3, (gesture.s0 * Math.hypot(b[0] - a[0], b[1] - a[1])) / gesture.d0));
      p.r = Math.round(gesture.r0 + ((Math.atan2(b[1] - a[1], b[0] - a[0]) - gesture.a0) * 180) / Math.PI);
    } else if (!gesture.pinch) {
      const [px, py] = canvasPt(e);
      p.x = Math.min(1, Math.max(0, px / cv.width + gesture.ox));
      p.y = Math.min(0.97, Math.max(0, py / cv.height + gesture.oy));
    }
    draw();
    syncSliders();
  });
  const end = (e) => {
    pts.delete(e.pointerId);
    if (pts.size) return;
    if (gesture && moved) {
      st.sample = false;
      save();
    }
    gesture = null;
    showSafe = false;
    draw();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener(
    'wheel',
    (e) => {
      if (!selected) return;
      e.preventDefault();
      const p = item(selected);
      if (e.shiftKey) p.r = Math.round((p.r || 0) + Math.sign(e.deltaY) * 3);
      else p.s = Math.min(2.5, Math.max(0.3, (p.s || 1) * (e.deltaY < 0 ? 1.05 : 0.95)));
      draw();
      syncSliders();
      save();
    },
    { passive: false }
  );
  cv.addEventListener('contextrestored', draw); // Android drops canvas memory in the background
}

// The selected sticker's tools, under the preview.
function renderSel() {
  if (!root) return;
  const box = $('.uv-sel'), p = selected && item(selected);
  box.hidden = !p;
  if (!p) return;
  $('.uv-sel-name').textContent = selected === 'quote' ? 'Daily quote' : p.name;
  $('[data-uv="sel-edit"]').hidden = selected === 'quote';
  syncSliders();
}
function syncSliders() {
  const p = selected && item(selected);
  if (!p || !root) return;
  $('[data-uv-range="s"]').value = Math.round((p.s || 1) * 100);
  $('[data-uv-range="r"]').value = Math.round(p.r || 0);
}

// ───────── panels: Dreams, Style, Save ─────────

const fmtDate = (d) => new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const switchRow = (key, title, note, on) => `<label class="switch-row"><span class="grow"><b>${title}</b>${note ? `<small>${note}</small>` : ''}</span>
  <input type="checkbox" class="toggle-switch" data-uv-set="${key}" ${on ? 'checked' : ''}></label>`;

function renderPanel() {
  if (!root) return;
  root.querySelectorAll('[data-uv="tab"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
  // morph, like the rest of the app: ticks draw, bars grow and switches slide instead of blinking
  morph($('.uv-panel'), tab === 'style' ? stylePanel() : tab === 'save' ? savePanel() : dreamsPanel());
}

function dreamsPanel() {
  const total = st.goals.reduce((a, g) => a + g.steps.length, 0), done = st.goals.reduce((a, g) => a + Math.min(g.done, g.steps.length), 0);
  const reached = st.goals.filter((g) => g.done >= g.steps.length).length;
  return `
    ${native() && !st.live ? `<button type="button" class="btn primary block uv-live" data-uv="live-on">Use as my wallpaper</button>` : ''}
    ${
      st.sample
        ? `<section class="panel glass uv-sample">
            <p><b>This is a sample board.</b> Tick a step to see the wallpaper change, then make it yours.</p>
            <div class="btn-row"><button type="button" class="btn primary" data-uv="sample-clear">Start my own</button><button type="button" class="btn secondary" data-uv="sample-keep">Keep these</button></div>
          </section>`
        : ''
    }
    <div class="section-head"><h2>My dreams</h2><span class="uv-count">${st.goals.length ? `${done} of ${total} steps · ${reached} reached` : ''}</span></div>
    ${st.goals.length > 8 ? `<p class="notice uv-notice">6 to 8 dreams look best on a phone. Big boards get small and hard to read.</p>` : ''}
    ${st.goals.length ? st.goals.map(goalCard).join('') : `<p class="empty">No dreams yet. Add one below, or put one of your roadmaps on the board.</p>`}
    <div class="uv-add"><button type="button" class="btn secondary block" data-uv="add">${icon.plus}Add a dream</button></div>`;
}

function goalCard(g) {
  const n = Math.min(g.done, g.steps.length), fin = n >= g.steps.length;
  const key = g.imgs[Math.min(n, g.steps.length - 1)] || g.imgs.find(Boolean);
  const sub = fin ? 'Reached!' : `${n}/${g.steps.length} steps${g.date ? ` · by ${fmtDate(g.date)}` : ''}`;
  return `<article class="uv-goal glass ${fin ? 'fin' : ''}" style="--c:${g.color}">
    <header>
      ${key ? `<img class="uv-thumb" src="${esc(thumbSrc(key))}" alt="">` : `<span class="uv-thumb" style="background:${g.color}"></span>`}
      <span class="uv-title"><b>${esc(g.name)}</b><small>${g.rm ? `<span class="uv-linked">${icon.road}Roadmap</span> · ` : ''}${sub}</small></span>
      <button type="button" class="btn-ghost-icon" data-uv="edit" data-id="${esc(g.id)}" aria-label="Edit ${esc(g.name)}">${icon.pen}</button>
    </header>
    <div class="bar"><div class="bar-fill" style="width:${Math.round((n / g.steps.length) * 100)}%"></div></div>
    <ol class="uv-steps">${g.steps
      .map(
        (s, k) => `<li><button type="button" class="uv-step ${k < n ? 'ok' : ''} ${k === n ? 'cur' : ''} ${k === g.steps.length - 1 ? 'last' : ''}" role="checkbox" aria-checked="${k < n}" data-uv="tick" data-id="${esc(g.id)}" data-k="${k}">
          <span class="uv-tick"></span><span class="uv-st">${esc(s)}</span>${k === n ? '<em>Now</em>' : ''}</button></li>`
      )
      .join('')}</ol>
  </article>`;
}

function stylePanel() {
  const V = native();
  const seg = (name, val, opts) => `<div class="seg uv-seg">${opts.map(([v, l]) => `<button type="button" data-uv="${name}" data-v="${v}" aria-pressed="${val === v}">${l}</button>`).join('')}</div>`;
  return `
    <section class="panel glass settings">
      <div class="panel-head"><h2>Board theme</h2><span>${esc(THEMES[st.theme].name)}</span></div>
      <div class="uv-themes" role="radiogroup" aria-label="Board theme">${Object.entries(THEMES)
        .map(([k, v]) => {
          const bg = `${(v.blobs || []).map((c, i) => `radial-gradient(circle at ${['20% 20%', '85% 55%', '40% 90%'][i]},${c}bb,${c}00 60%)`).join(',')}${v.blobs ? ',' : ''}linear-gradient(160deg,${v.bg[0]},${v.bg[1]})`;
          return `<button type="button" class="uv-theme" role="radio" aria-checked="${st.theme === k}" data-uv="theme" data-v="${k}"><span style="background:${bg}"></span><small>${esc(v.name)}</small></button>`;
        })
        .join('')}</div>
    </section>
    <section class="panel glass settings">
      <div class="panel-head"><h2>Board</h2></div>
      ${switchRow('quote', 'Daily quote', 'A new one every morning', st.quote.on)}
      ${switchRow('year', 'Year title', '', st.year.on)}
      ${st.year.on ? `<input class="input uv-year" data-uv-text="year" maxlength="14" value="${esc(st.year.text)}" aria-label="Year title text" placeholder="2027">` : ''}
      ${switchRow('clock', 'Show the lock-screen clock', 'Only in the preview, so you can keep stickers clear of it', st.lockPreview)}
      <button type="button" class="btn secondary block uv-gap" data-uv="arrange">${icon.wand}Tidy up the board</button>
    </section>
    ${
      V
        ? `<section class="panel glass settings">
            <div class="panel-head"><h2>Wallpaper</h2></div>
            ${switchRow('live', 'Update my wallpaper by itself', 'When you leave the app after a change, and every morning with a new quote', st.live)}
            <p class="settings-note">Set it on</p>
            ${seg('target', st.target, [['lock', 'Lock screen'], ['home', 'Home screen'], ['both', 'Both']])}
            <p class="settings-note">Lock screen looks best: home-screen icons cover some stickers.</p>
          </section>`
        : `<section class="panel glass settings">
            <div class="panel-head"><h2>Wallpaper size</h2></div>
            <select class="input uv-size" data-uv-size aria-label="Wallpaper size">
              <optgroup label="Phone"><option value="auto">Fit this phone</option><option value="1080x2400">1080 × 2400 (most Android)</option><option value="1080x2340">1080 × 2340</option><option value="1080x1920">1080 × 1920 (16:9)</option><option value="1170x2532">1170 × 2532 (iPhone)</option><option value="1440x3200">1440 × 3200 (QHD)</option></optgroup>
              <optgroup label="Mac"><option value="screen">Fit this computer</option><option value="2560x1664">MacBook Air 13"</option><option value="2880x1864">MacBook Air 15"</option><option value="3024x1964">MacBook Pro 14"</option><option value="3456x2234">MacBook Pro 16"</option><option value="2560x1600">Older MacBook 13"</option><option value="4480x2520">iMac 24"</option></optgroup>
              <optgroup label="Windows"><option value="1920x1080">Full HD (1920 × 1080)</option><option value="1920x1200">1920 × 1200</option><option value="1366x768">Small laptop (1366 × 768)</option><option value="2560x1440">QHD (2560 × 1440)</option><option value="2880x1800">2880 × 1800</option><option value="3840x2160">4K (3840 × 2160)</option></optgroup>
            </select>
          </section>`
    }`;
}

function savePanel() {
  const V = native(), shot = !V && inApp();
  return `
    <section class="panel glass settings">
      <div class="panel-head"><h2>Save the wallpaper</h2></div>
      <div class="uv-btns">
        <button type="button" class="btn primary block" data-uv="download">${icon.down}${V ? 'Save to Pictures' : shot ? 'Download to gallery' : 'Download wallpaper'}</button>
        ${shot ? '' : `<button type="button" class="btn secondary block" data-uv="share">${icon.share}Share image</button>`}
      </div>
      ${
        shot
          ? `<p class="settings-note">Opens your board in Chrome and downloads it to your Gallery. Then open it there → ⋮ → “Set as wallpaper”.</p>`
          : V
          ? `<p class="settings-note">Or turn on “Update my wallpaper by itself” under Style, and the app sets it for you.</p>`
          : `<p class="settings-note">On Android: open the picture in Gallery, tap ⋮, then “Set as wallpaper”. On a computer, pick a Mac or Windows size under Style first.</p>`
      }
    </section>
    <section class="panel glass settings">
      <div class="panel-head"><h2>Backup</h2></div>
      <p class="settings-note">The board and your photos are saved only on this device. Keep a backup before you clear the app or change phones.</p>
      <div class="uv-btns">
        <button type="button" class="btn secondary block" data-uv="backup">${shot ? 'Copy backup' : 'Download backup'}</button>
        ${shot ? `<button type="button" class="btn secondary block" data-uv="paste-restore">Paste a backup</button>` : ''}
        <label class="btn secondary block" tabindex="0">Restore from file<input type="file" accept="application/json,.json" data-uv-restore hidden></label>
      </div>
    </section>
    <section class="panel glass settings">
      <div class="panel-head"><h2>Tips</h2></div>
      <p class="settings-note">Xiaomi, Redmi, Realme or OPPO: turn off “Glance”, “Wallpaper carousel” or “Lock screen magazine”, or it will replace your lock-screen wallpaper.</p>
      <button type="button" class="btn secondary block uv-gap" data-uv="reset">Start a fresh board</button>
      <p class="settings-note">Stickers: photos from Unsplash.</p>
    </section>`;
}

// ───────── actions ─────────

const ACTIONS = {
  tab: (el) => {
    tab = el.dataset.tab;
    renderPanel();
    if (tab === 'style') syncSizeSelect();
  },
  'sel-edit': () => editSheet(selected),
  'sel-done': () => {
    selected = null;
    draw();
    renderSel();
  },
  tick: (el) => tick(st.goals.find((g) => g.id === el.dataset.id), Number(el.dataset.k)),
  edit: (el) => editSheet(el.dataset.id),
  add: () => addSheet(),
  'live-on': () => {
    st.live = true;
    save();
    renderPanel();
    toast('Done! Your wallpaper now follows your dreams.');
  },
  'sample-keep': () => {
    st.sample = false;
    save();
    renderPanel();
  },
  'sample-clear': () => {
    st.goals = [];
    st.sample = false;
    arrange(st, ...exportSize());
    save();
    refresh();
    addSheet();
  },
  theme: (el) => {
    st.theme = el.dataset.v;
    save();
    renderPanel();
    draw();
  },
  target: (el) => {
    st.target = el.dataset.v;
    lastPush = '';
    save();
    renderPanel();
  },
  arrange: () => {
    arrange(st, ...exportSize());
    save();
    draw();
    toast('Board tidied up.');
  },
  download: () => download(),
  share: () => shareImg(),
  backup: () => backup(),
  'paste-restore': () => pasteRestore(),
  reset: async () => {
    if (!confirm('Start a fresh, empty board? Your dreams and photos will be removed from the board.')) return;
    const keep = { live: st.live, target: st.target, theme: st.theme, size: st.size, lockPreview: st.lockPreview };
    st = defaultState();
    Object.assign(st, keep, { goals: [], sample: false });
    arrange(st, ...exportSize());
    selected = null;
    save();
    refresh();
    gcUploads();
  },
};
function onClick(e) {
  const el = e.target.closest('[data-uv]');
  if (el && root.contains(el)) ACTIONS[el.dataset.uv]?.(el);
}
function onInput(e) {
  const t = e.target;
  if (t.dataset.uvRange && selected) {
    const p = item(selected);
    if (t.dataset.uvRange === 's') p.s = t.value / 100;
    else p.r = +t.value;
    draw();
    save();
  } else if (t.dataset.uvText === 'year') {
    st.year.text = t.value.slice(0, 14);
    draw();
    save();
  }
}
function onChange(e) {
  const t = e.target;
  if (t.dataset.uvSet) {
    const k = t.dataset.uvSet, on = t.checked;
    if (k === 'quote') st.quote.on = on;
    if (k === 'year') st.year.on = on;
    if (k === 'clock') st.lockPreview = on;
    if (k === 'live') {
      st.live = on;
      if (!on) {
        lastPush = '';
        native()?.stop().catch(() => {});
      }
      toast(on ? 'Your wallpaper follows your dreams again.' : 'Automatic wallpaper is off. Your current wallpaper stays.');
    }
    save();
    draw();
    renderPanel();
  } else if (t.hasAttribute('data-uv-size')) {
    const [w0, h0] = exportSize();
    st.size = t.value;
    const [w1, h1] = exportSize();
    if (w0 > h0 !== w1 > h1) swapLayout();
    save();
    sizeCanvas();
    draw();
  } else if (t.hasAttribute('data-uv-restore')) restore(t);
}
function syncSizeSelect() {
  const s = root?.querySelector('[data-uv-size]');
  if (s) s.value = st.size;
}

// Tick step k: everything before it is done. Tapping a done step undoes it and the ones after.
function tick(g, k) {
  if (!g) return;
  const was = g.done >= g.steps.length, want = k < g.done ? k : k + 1;
  if (g.rm) {
    const r = roadmap.get(g.rm);
    if (r) r.steps.forEach((s, i) => s.done !== i < want && roadmap.toggleStep(r.id, s.id));
    syncRoadmaps();
  } else g.done = want;
  st.sample = false;
  if (!was && g.done >= g.steps.length) {
    confetti();
    toast(`Dream reached: ${g.name}! 🎉`);
  } else if (g.done > k) toast(`Next: ${g.steps[g.done] || g.name}`);
  save();
  refresh();
}

// ───────── sheets (UltraHabit's bottom sheets) ─────────

function sheet(inner, cls = '') {
  const el = document.createElement('div');
  el.className = 'sheet-backdrop';
  el.innerHTML = `<div class="sheet glass uv-sheet ${cls}" role="dialog" aria-modal="true"><div class="uv-sheet-body">${inner}</div></div>`;
  document.body.appendChild(el);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    el.classList.add('closing');
    setTimeout(() => el.remove(), 280);
    el.onclosed?.();
  };
  el.addEventListener('click', (e) => (e.target === el || e.target.closest('[data-close]')) && close());
  el.close = close;
  return el;
}
const sheetHead = (title) => `<div class="uv-sheet-head"><h2>${title}</h2><button type="button" class="btn-ghost-icon" data-close aria-label="Close">${icon.x}</button></div>`;

function addSheet() {
  const linked = new Set(st.goals.map((g) => g.rm).filter(Boolean));
  const rms = roadmap.list().filter((r) => !linked.has(r.id));
  const tpls = [...TEMPLATES].sort((a, b) => (TREND.indexOf(a.name) + 1 || 999) - (TREND.indexOf(b.name) + 1 || 999));
  const lib = (k) => LIBRARY.find((l) => l.id === k || l.key === k)?.src || '';
  const s = sheet(`${sheetHead('Add a dream')}
    ${
      rms.length
        ? `<p class="caps">From your roadmaps</p><div class="uv-rms">${rms
            .map((r) => `<button type="button" class="uv-rm glass" data-rm="${esc(r.id)}">${icon.road}<span><b>${esc(r.title)}</b><small>${r.steps.length} steps · ticks stay in step with Roadmaps</small></span></button>`)
            .join('')}</div><p class="caps">Or pick a dream</p>`
        : ''
    }
    <input type="search" class="input uv-search" placeholder="Search ${TEMPLATES.length} dreams: car, marathon, Umrah…" aria-label="Search dreams">
    <div class="uv-tpls">
      <button type="button" class="uv-tpl blank" data-blank><b>${icon.plus}Blank dream</b><small>Write your own steps</small></button>
      ${tpls.map((t, i) => `<button type="button" class="uv-tpl" data-tpl="${TEMPLATES.indexOf(t)}" data-name="${esc(t.name.toLowerCase())}"><img src="${esc(lib(t.imgs.at(-1)))}" alt="" loading="lazy"><b>${esc(t.name)}</b><small>${t.steps.length} steps</small></button>`).join('')}
    </div>`, 'uv-sheet-tall');
  s.querySelector('.uv-search').addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    s.querySelectorAll('[data-tpl]').forEach((b) => (b.hidden = !!q && !b.dataset.name.includes(q)));
  });
  s.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tpl]'), rm = e.target.closest('[data-rm]');
    if (t) addGoal(TEMPLATES[+t.dataset.tpl]);
    else if (e.target.closest('[data-blank]')) addGoal({ name: 'My dream', style: 'banner', color: COLORS[st.goals.length % COLORS.length], steps: ['First step', 'Second step', 'My dream'], imgs: [] }, true);
    else if (rm) addRoadmap(rm.dataset.rm);
    else return;
    s.close();
  });
}
async function addGoal(t, edit) {
  const g = goalFrom(t, Math.max(0, ...st.goals.map((x) => x.z)) + 1);
  st.goals.push(g);
  await placed(g);
  if (edit) editSheet(g.id);
}
async function addRoadmap(id) {
  const r = roadmap.get(id);
  if (!r) return;
  const g = goalFrom({ name: r.title, style: 'banner', color: COLORS[st.goals.length % COLORS.length], steps: [r.title] }, Math.max(0, ...st.goals.map((x) => x.z)) + 1);
  Object.assign(g, { rm: r.id, rmImgs: { goal: guessSticker(r.title) } });
  linkSteps(g, r);
  st.goals.push(g);
  await placed(g);
}
async function placed(g) {
  st.sample = false;
  await ensureImages();
  const tidied = placeNew(g);
  save();
  refresh();
  toast(tidied ? `Added “${g.name}”. The board was tidied to make room.` : `Added “${g.name}”. Tap ✎ to change it.`);
}

// Edit a dream on a draft; Save commits it.
function editSheet(id) {
  const g = st.goals.find((x) => x.id === id);
  if (!g) return;
  const d = structuredClone(g);
  const s = sheet('<form class="uv-edit" autocomplete="off"></form>', 'uv-sheet-tall');
  const f = s.querySelector('form');
  const grow = (t) => {
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 2 + 'px';
  };
  const paint = () => {
    f.innerHTML = `${sheetHead(d.rm ? 'Edit dream' : 'Edit dream')}
      ${
        d.rm
          ? `<p class="settings-note uv-left">${icon.road} Linked to your roadmap “${esc(d.name)}”. Change its name and steps in Roadmaps.</p>`
          : `<label class="field-label" for="uv-name">Dream</label><input id="uv-name" class="input" name="name" maxlength="80" required value="${esc(d.name)}">`
      }
      <p class="field-label">Sticker style</p>
      <div class="uv-chips">${Object.entries(STYLE_NAMES).map(([k, v]) => `<button type="button" class="chip-btn" data-style="${k}" aria-pressed="${d.style === k}">${esc(v)}</button>`).join('')}</div>
      <p class="field-label">Colour</p>
      <div class="uv-swatches">${COLORS.map((c) => `<button type="button" class="uv-sw" data-color="${c}" aria-label="Colour ${c}" aria-pressed="${d.color === c}" style="background:${c}"></button>`).join('')}</div>
      <label class="field-label" for="uv-date">Target date (optional)</label>
      <input id="uv-date" class="input" type="date" name="date" value="${esc(d.date)}">
      <p class="field-label uv-steps-head"><span>${d.rm ? 'Stickers for each step' : 'Steps, in order (the last one is the dream itself)'}</span><button type="button" class="link-btn" data-all>Same sticker for all</button></p>
      <ol class="uv-esteps">${d.steps
        .map(
          (s, i) => `<li>
            <button type="button" class="uv-sbtn" data-pick="${i}" aria-label="Sticker for step ${i + 1}">${d.imgs[i] ? `<img src="${esc(thumbSrc(d.imgs[i]))}" alt="">` : icon.plus}</button>
            ${d.rm ? `<span class="uv-st">${esc(s)}</span>` : `<textarea class="input" rows="1" maxlength="100" data-step="${i}" aria-label="Step ${i + 1}">${esc(s)}</textarea>
            <button type="button" class="btn-ghost-icon" data-up="${i}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${icon.up}</button>
            <button type="button" class="btn-ghost-icon" data-del="${i}" aria-label="Delete step" ${d.steps.length < 2 ? 'disabled' : ''}>${icon.x}</button>`}
          </li>`
        )
        .join('')}</ol>
      ${!d.rm && d.steps.length < 15 ? `<button type="button" class="chip-btn" data-addstep>${icon.plus}Add step</button>` : ''}
      <div class="sheet-actions">
        <button class="btn primary block">Save</button>
        <button type="button" class="btn secondary block" data-remove>${d.rm ? 'Take off the board' : 'Delete dream'}</button>
      </div>`;
    f.querySelectorAll('textarea').forEach(grow);
  };
  paint();
  f.addEventListener('input', (e) => {
    const t = e.target;
    if (t.name === 'name') d.name = t.value;
    if (t.name === 'date') d.date = t.value;
    if (t.dataset.step) {
      d.steps[+t.dataset.step] = t.value.replace(/\n/g, ' ');
      grow(t);
    }
  });
  f.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b || b.type === 'submit' || !f.contains(b)) return;
    const ds = b.dataset;
    if (ds.style) d.style = ds.style;
    else if (ds.color) d.color = ds.color;
    else if (ds.pick != null || 'all' in ds) {
      const k = await pickSticker();
      if (k == null) return;
      if ('all' in ds) d.imgs = d.steps.map(() => k);
      else d.imgs[+ds.pick] = k;
    } else if (ds.up) {
      const i = +ds.up;
      [d.steps[i], d.steps[i - 1]] = [d.steps[i - 1], d.steps[i]];
      [d.imgs[i], d.imgs[i - 1]] = [d.imgs[i - 1], d.imgs[i]];
    } else if (ds.del) {
      const i = +ds.del;
      d.steps.splice(i, 1);
      d.imgs.splice(i, 1);
      if (i < d.done) d.done--;
      d.done = Math.min(d.done, d.steps.length);
    } else if ('addstep' in ds) {
      const at = d.steps.length - 1;
      d.steps.splice(at, 0, '');
      d.imgs.splice(at, 0, d.imgs.at(-1) || '');
      d.done = Math.min(d.done, at);
      paint();
      f.querySelectorAll('textarea')[at]?.focus();
      return;
    } else if ('remove' in ds) {
      if (!confirm(d.rm ? `Take “${d.name}” off the board? The roadmap stays.` : `Delete “${d.name}”?`)) return;
      st.goals = st.goals.filter((x) => x.id !== d.id);
      if (selected === d.id) selected = null;
      s.close();
      save();
      refresh();
      gcUploads();
      return;
    } else return;
    paint();
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (d.rm) {
      const r = roadmap.get(d.rm);
      if (r) d.rmImgs = Object.fromEntries([...r.steps.map((x, i) => [x.id, d.imgs[i]]), ['goal', d.imgs.at(-1)]].filter(([, v]) => v));
    } else {
      d.name = d.name.trim() || 'My dream';
      const keep = d.steps.map((x, i) => (x.trim() ? i : -1)).filter((i) => i >= 0);
      if (!keep.length) return toast('Add at least one step.', true);
      d.done = keep.filter((i) => i < d.done).length;
      d.imgs = keep.map((i) => d.imgs[i] || '');
      d.steps = keep.map((i) => d.steps[i].trim());
    }
    const i = st.goals.findIndex((x) => x.id === d.id);
    if (i < 0) return s.close();
    st.goals[i] = d;
    st.sample = false;
    syncRoadmaps();
    s.close();
    save();
    refresh();
    gcUploads();
  });
}

function pickSticker() {
  return new Promise((res) => {
    let done = false;
    const s = sheet(`${sheetHead('Pick a sticker')}
      <p class="settings-note uv-left">A PNG with a see-through background becomes a cut-out sticker with a white outline. A normal photo gets a photo border.</p>
      <div class="uv-pick">
        <label class="uv-pk up" tabindex="0"><input type="file" accept="image/*" hidden><b>${icon.plus}</b><small>Your photo</small></label>
        <button type="button" class="uv-pk" data-k=""><b>∅</b><small>No sticker</small></button>
        ${LIBRARY.map((l) => `<button type="button" class="uv-pk" data-k="${l.key}" title="${esc(l.name)}"><img src="${esc(l.src)}" alt="${esc(l.name)}" loading="lazy"><small>${esc(l.name)}</small></button>`).join('')}
      </div>`, 'uv-sheet-tall');
    const fin = (v) => {
      if (done) return;
      done = true;
      s.close();
      res(v);
    };
    s.onclosed = () => fin(null);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (b) fin(b.dataset.k);
    });
    const up = s.querySelector('.up');
    up.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), up.querySelector('input').click()));
    up.querySelector('input').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        toast('Making your sticker…');
        fin(await addUpload(f));
      } catch {
        toast('Could not read that image.', true);
      }
    });
  });
}

// ───────── save, share, backup ─────────

let exportCv;
async function renderFull(day = dayNumber(), type = 'image/png', q = 0.92) {
  await loadFonts();
  syncRoadmaps();
  await ensureImages();
  const [W, H] = exportSize();
  exportCv ||= document.createElement('canvas');
  const c = exportCv;
  if (c.width !== W || c.height !== H) Object.assign(c, { width: W, height: H });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.clearRect(0, 0, W, H);
  renderBoard(x, W, H, st, { images, quote: quoteFor(st.quote.lang, day), cpu: true });
  // A failed draw (out of memory) is empty or pure black; every theme is coloured, so never hand that out.
  for (const [px, py] of [[2, 2], [W - 3, 2], [2, H - 3], [W - 3, H - 3]]) {
    const d = x.getImageData(px, py, 1, 1).data;
    if (d[3] < 255 || d[0] + d[1] + d[2] === 0) return null;
  }
  return c.toDataURL(type, q);
}
async function download() {
  const url = await renderFull();
  if (!url) return toast('Could not draw the wallpaper. Please try again.', true);
  const V = native();
  if (V) return V.saveImage({ data: url.split(',')[1] }).then(() => toast('Saved to Pictures/UltraHabit.'), () => toast('Could not save the picture.', true));
  if (inApp()) return openInBrowser();
  Object.assign(document.createElement('a'), { href: url, download: 'ultrahabit-vision-board.png' }).click();
  const [w, h] = exportSize();
  toast(w > h ? 'Downloaded. Right-click it to set it as your desktop picture.' : 'Downloaded. Set it as your wallpaper from your gallery.');
}
async function shareImg() {
  const url = await renderFull();
  if (!url) return toast('Could not draw the wallpaper. Please try again.', true);
  const V = native();
  if (V) return V.shareImage({ data: url.split(',')[1] }).catch(() => toast('Could not share.', true));
  if (inApp()) return openInBrowser();
  const file = new File([await (await fetch(url)).blob()], 'ultrahabit-vision-board.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My vision board' });
    } catch {}
  } else download();
}
async function backup() {
  const ups = {};
  for (const k of new Set(st.goals.flatMap((g) => [...g.imgs, ...Object.values(g.rmImgs || {})]).filter((k) => k.startsWith('up:')))) {
    const rec = await idb('readonly', (s) => s.get(k)).catch(() => null);
    if (rec?.blob) ups[k] = { photo: rec.photo, data: await new Promise((r) => Object.assign(new FileReader(), { onload: (e) => r(e.target.result) }).readAsDataURL(rec.blob)) };
  }
  const text = JSON.stringify({ app: 'ultravision', board: st, uploads: ups });
  const name = `vision-board-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const V = native();
  if (V) return V.saveText({ text, name }).then(() => toast('Backup saved to Downloads/UltraHabit.'), () => toast('Could not save the backup.', true));
  if (inApp()) return copyText(text).then((ok) => toast(ok ? 'Backup copied. Paste it into a note or chat to keep it safe.' : 'Could not copy the backup.', !ok));
  Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }).click();
  toast('Backup saved.');
}
// Takes UltraHabit and UltraVision backups alike.
async function restore(input) {
  const f = input.files[0];
  input.value = '';
  if (f) restoreText(await f.text());
}
function pasteRestore() {
  const t = prompt('Paste your vision board backup here:');
  if (t?.trim()) restoreText(t.trim());
}
async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const a = Object.assign(document.createElement('textarea'), { value: t });
    document.body.append(a);
    a.select();
    const ok = document.execCommand('copy');
    a.remove();
    return ok;
  }
}
// shortcut: the current APK can't save files, so Chrome draws and downloads the board (vision-save.html); the Vision plugin replaces this.
async function openInBrowser() {
  const d = Math.min(3, devicePixelRatio || 1), w = Math.round(Math.min(screen.width, screen.height) * d), h = Math.round(Math.max(screen.width, screen.height) * d);
  const pack = async (o) => {
    const bytes = new Uint8Array(await new Response(new Blob([JSON.stringify(o)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  syncRoadmaps();
  await ensureImages();
  // Your own photos go along, shrunk, so the link stays small enough for Android to pass to Chrome.
  const p = {};
  for (const k of new Set(st.goals.flatMap((g) => g.imgs).filter((k) => k?.startsWith('up:')))) {
    const i = images.get(k);
    if (!i) continue;
    const z = Math.min(1, 420 / Math.max(i.naturalWidth, i.naturalHeight)), c = Object.assign(document.createElement('canvas'), { width: Math.round(i.naturalWidth * z), height: Math.round(i.naturalHeight * z) });
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    p[k] = { d: i.isPhoto ? c.toDataURL('image/jpeg', 0.8) : c.toDataURL('image/png'), photo: i.isPhoto };
  }
  const o = { b: st, w, h, day: dayNumber(), p };
  let data = await pack(o);
  if (data.length > 400000) {
    data = await pack({ ...o, p: {} });
    toast('Your photos are too big to send along, so they are left out of this picture.', true);
  }
  location.href = new URL('vision-save.html', config.UPDATES_URL).href + '#' + data;
}
async function restoreText(text) {
  try {
    const o = JSON.parse(text);
    if (o.app !== 'ultravision') throw 0;
    const board = clean(o.board);
    if (!confirm('Restore this backup? It replaces your current board.')) return;
    for (const [k, v] of Object.entries(o.uploads || {})) {
      if (!/^up:[\w-]{4,40}$/.test(k) || typeof v?.data !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(v.data)) continue;
      const blob = await (await fetch(v.data)).blob();
      await idb('readwrite', (s) => s.put({ blob, photo: !!v.photo }, k));
      images.delete(k);
    }
    st = board;
    syncRoadmaps();
    selected = null;
    save();
    sizeCanvas();
    refresh();
    toast('Backup restored.');
  } catch {
    toast('That is not a vision board backup.', true);
  }
}

// ───────── Android: the wallpaper follows the board ─────────

// Renders the next 14 days ahead, so the daily quote changes even while the app stays closed.
let nativeT, lastPush = '', pushing = false, again = false;
function pushNative() {
  if (!native() || !st.live) return;
  clearTimeout(nativeT);
  nativeT = setTimeout(runPush, 250);
}
async function runPush() {
  const V = native();
  if (pushing) return void (again = true);
  const sig = dayNumber() + JSON.stringify(st);
  if (sig === lastPush) return;
  pushing = true;
  try {
    if (!nativeSize) {
      const { w, h } = await V.screenSize();
      if (w > 0 && h > 0) nativeSize = [Math.min(w, h), Math.max(w, h)];
    }
    const today = dayNumber(), days = st.quote.on ? 14 : 1, frames = [];
    for (let i = 0; i < days; i++) {
      const d = await renderFull(today + i, 'image/jpeg', 0.92);
      if (!d) throw new Error('blank frame');
      frames.push({ day: today + i, data: d.split(',')[1] });
      // hand over today's at once (the phone may lock right after a tick), the rest when ready
      if (i === 0 || i === days - 1) {
        await V.beginFrames();
        for (const fr of frames) await V.addFrame(fr);
        await V.commitFrames({ target: st.target });
      }
      await new Promise((r) => setTimeout(r, 0));
    }
    lastPush = sig;
  } catch {
    /* keep the wallpaper that's already set */
  } finally {
    pushing = false;
    if (again) {
      again = false;
      runPush();
    }
  }
}

// Called on every app render: roadmap ticks elsewhere in the app reach the board and wallpaper.
export function sync() {
  if (!syncRoadmaps()) return;
  save();
  if (root?.isConnected) refresh();
}

// Card text for the Habits screen.
export function summary() {
  syncRoadmaps();
  if (st.sample || !st.goals.length) return null;
  const g = st.goals.find((x) => x.done < x.steps.length);
  return { count: st.goals.length, next: g ? `${g.name}: ${g.steps[g.done]}` : 'Every dream reached' };
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = Object.assign(document.createElement('canvas'), { className: 'uv-confetti', width: innerWidth, height: innerHeight });
  document.body.appendChild(c);
  const x = c.getContext('2d');
  const P = Array.from({ length: 140 }, () => ({ x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4, c: COLORS[(Math.random() * COLORS.length) | 0], r: Math.random() * 6.28, s: 5 + Math.random() * 6 }));
  const t0 = performance.now();
  (function f(t) {
    x.clearRect(0, 0, c.width, c.height);
    for (const p of P) {
      p.vy += 0.35;
      p.x += p.vx;
      p.y += p.vy;
      p.r += 0.2;
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.r);
      x.fillStyle = p.c;
      x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      x.restore();
    }
    if (t - t0 < 2200) requestAnimationFrame(f);
    else c.remove();
  })(t0);
}

// For tests in the browser console.
window.__vision = { get state() { return st; }, renderFull, clean, syncRoadmaps };
