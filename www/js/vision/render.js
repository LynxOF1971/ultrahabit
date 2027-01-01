// UltraVision canvas renderer: one engine for the live preview, the PNG download and the Android wallpaper.
// Every item is anchored at its TOP-CENTER (x,y in 0..1 of the canvas), then rotated (r, degrees) and scaled (s).
export const SAFE_TOP = 0.30, SAFE_BOTTOM = 0.06; // lock-screen clock area / bottom shortcuts
// desktop (landscape) boards: size by height, and keep only a thin top bar and the dock free
export const unit = (W, H) => W > H ? H / 460 : W / 360;
export const safe = (W, H) => W > H ? [.05, .1] : [SAFE_TOP, SAFE_BOTTOM];

export const THEMES = {
  cork:   { name: 'Cork board',  bg: ['#c99a62', '#a36f3c'], speck: ['rgba(255,255,255,.10)', 'rgba(70,35,8,.28)'], ink: '#fff' },
  kraft:  { name: 'Kraft paper', bg: ['#d9b98c', '#c29a66'], speck: ['rgba(255,255,255,.12)', 'rgba(90,60,20,.18)'], fiber: true, ink: '#3a2a14' },
  night:  { name: 'Midnight',    bg: ['#23252d', '#0e0f13'], speck: ['rgba(255,255,255,.05)', 'rgba(0,0,0,.35)'], vignette: true, ink: '#fff' },
  cream:  { name: 'Cream grid',  bg: ['#fbf6ec', '#efe6d4'], dots: 'rgba(120,100,70,.22)', ink: '#2b2418' },
  blush:  { name: 'Blush',       bg: ['#f9dfe3', '#f1c4cc'], grid: 'rgba(255,255,255,.55)', ink: '#5a2a35' },
  chalk:  { name: 'Chalkboard',  bg: ['#2f4a3e', '#1f3329'], speck: ['rgba(255,255,255,.06)', 'rgba(0,0,0,.25)'], smudge: true, vignette: true, ink: '#f4f1e6' },
  aurora: { name: 'Aurora',      bg: ['#0f1b33', '#070b16'], blobs: ['#2fd6a0', '#7a5cff', '#1aa3ff'], speck: ['rgba(255,255,255,.05)', 'rgba(0,0,0,.2)'], ink: '#fff' },
  sunset: { name: 'Sunset',      bg: ['#ffb38a', '#f0648a'], blobs: ['#ffd27a', '#ff7a59', '#c44dff'], ink: '#fff' },
  ocean:  { name: 'Ocean',       bg: ['#1b6f86', '#0b2d4a'], blobs: ['#39d0d8', '#2a6bff', '#7ee8c8'], ink: '#fff' },
  galaxy: { name: 'Galaxy',      bg: ['#14101f', '#05040a'], blobs: ['#6b2dff', '#ff3d9a'], stars: true, ink: '#fff' },
  lilac:  { name: 'Lilac glass', bg: ['#ece6ff', '#d8ccff'], blobs: ['#ffffff', '#b9a4ff', '#ffc6e8'], ink: '#3b2a6b' },
  mint:   { name: 'Mint',        bg: ['#e4f7ee', '#c4ead8'], dots: 'rgba(40,110,80,.18)', ink: '#1d4a37' },
  terra:  { name: 'Terracotta',  bg: ['#d27a55', '#a24f33'], speck: ['rgba(255,255,255,.08)', 'rgba(60,20,5,.22)'], ink: '#fff' },
  denim:  { name: 'Denim',       bg: ['#4f6e9a', '#2c4266'], speck: ['rgba(255,255,255,.06)', 'rgba(0,0,0,.2)'], fiber: true, ink: '#fff' },
  matcha: { name: 'Matcha',      bg: ['#a9bf7a', '#7d9550'], speck: ['rgba(255,255,255,.10)', 'rgba(40,60,10,.18)'], fiber: true, ink: '#fff' },
  paper:  { name: 'Clean white', bg: ['#ffffff', '#eeeeea'], speck: ['rgba(0,0,0,.03)', 'rgba(0,0,0,.05)'], ink: '#1d1d1f' },
};

const F = {
  bold: (px) => `${px}px Anton, "Hind Siliguri", Impact, sans-serif`,
  hand: (px) => `700 ${px}px Caveat, Galada, "Hind Siliguri", cursive`,
  ui: (w, px) => `${w} ${px}px "UV Inter", "Hind Siliguri", system-ui, sans-serif`,
};

function rng(seed) { // mulberry32: same seed, same texture every render
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

const bgCache = new Map();
function background(theme, W, H, cpu) {
  const key = theme + W + 'x' + H + (cpu ? 'c' : '');
  const hit = bgCache.get(key);
  // Android drops GPU canvas memory when the app is in the background (that made black wallpapers):
  // keep the texture on a CPU canvas and rebuild it if it was lost anyway
  if (hit && !hit.getContext('2d').isContextLost?.()) return hit;
  const T = THEMES[theme] || THEMES.cork, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', cpu ? { willReadFrequently: true } : undefined), R = rng(7), u = unit(W, H);
  const g = x.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, T.bg[0]); g.addColorStop(1, T.bg[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (T.blobs) T.blobs.forEach((col, i) => { // soft colour fields, like light through liquid glass
    const px = W * [.15, .85, .4][i % 3], py = H * [.22, .5, .85][i % 3], r = W * (.75 + R() * .25), gr = x.createRadialGradient(px, py, 0, px, py, r);
    gr.addColorStop(0, col + 'aa'); gr.addColorStop(.5, col + '33'); gr.addColorStop(1, col + '00'); x.fillStyle = gr; x.fillRect(0, 0, W, H); });
  if (T.stars) for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${.3 + R() * .7})`; const r = (R() * R() * 1.8 + .3) * u; x.beginPath(); x.arc(R() * W, R() * H, r, 0, 7); x.fill(); }
  if (T.speck) for (let i = 0; i < W * H / 90; i++) { x.fillStyle = T.speck[i & 1]; const r = (R() * 1.3 + .4) * u; x.fillRect(R() * W, R() * H, r, r); }
  if (T.fiber) { x.strokeStyle = 'rgba(90,60,20,.10)'; x.lineWidth = u * .6; for (let i = 0; i < 900; i++) { const px = R() * W, py = R() * H, a = R() * Math.PI; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * 10 * u, py + Math.sin(a) * 10 * u); x.stroke(); } }
  if (T.dots) { x.fillStyle = T.dots; for (let yy = 8 * u; yy < H; yy += 16 * u) for (let xx = 8 * u; xx < W; xx += 16 * u) { x.beginPath(); x.arc(xx, yy, u * 1.1, 0, 7); x.fill(); } }
  if (T.grid) { x.strokeStyle = T.grid; x.lineWidth = u; for (let p = 0; p < Math.max(W, H); p += 22 * u) { x.beginPath(); x.moveTo(p, 0); x.lineTo(p, H); x.moveTo(0, p); x.lineTo(W, p); x.stroke(); } }
  if (T.smudge) for (let i = 0; i < 26; i++) { const px = R() * W, py = R() * H, r = (40 + R() * 90) * u, gr = x.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, 'rgba(255,255,255,.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2); }
  if (T.vignette) { const v = x.createRadialGradient(W / 2, H / 2, H * .2, W / 2, H / 2, H * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); x.fillStyle = v; x.fillRect(0, 0, W, H); }
  if (bgCache.size > 6) bgCache.clear();
  bgCache.set(key, c); return c;
}

function rr(x, X, Y, w, h, r) { x.beginPath(); x.roundRect(X, Y, w, h, r); }
function shadow(x, u, k = 1) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 10 * u * k; x.shadowOffsetY = 5 * u * k; }
function noShadow(x) { x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0; }

// word-wrap (Bangla is wrapped per word too); shrinks the font until it fits maxLines
function fit(x, text, maxW, font, size, maxLines, min = .55) {
  for (let s = size; s >= size * min; s -= size * .05) {
    x.font = font(s); const lines = wrap(x, text, maxW);
    if (lines.length <= maxLines && lines.every(l => x.measureText(l).width <= maxW)) return { lines, size: s };
  }
  x.font = font(size * min); const all = wrap(x, text, maxW), lines = all.slice(0, maxLines);
  if (all.length > maxLines) { let l = lines[maxLines - 1]; while (l && x.measureText(l + '…').width > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l.trimEnd() + '…'; }
  return { lines, size: size * min };
}
function wrap(x, text, maxW) {
  const words = [], lines = []; let cur = '';
  for (const w of String(text).split(/\s+/).filter(Boolean)) {
    if (x.measureText(w).width <= maxW) { words.push(w); continue; }
    let part = ''; for (const ch of Array.from(w)) { if (x.measureText(part + ch).width > maxW && part) { words.push(part); part = ch; } else part += ch; } if (part) words.push(part);
  }
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines.length ? lines : [''];
}
function lines(x, L, cx, y, lh) { L.forEach((l, i) => x.fillText(l, cx, y + i * lh)); return L.length * lh; }

function pin(x, u, X, Y, color) {
  noShadow(x); x.save(); shadow(x, u, .4);
  const g = x.createRadialGradient(X - 2 * u, Y - 2 * u, u, X, Y, 8 * u); g.addColorStop(0, '#fff'); g.addColorStop(.25, color); g.addColorStop(1, shade(color, -40));
  x.fillStyle = g; x.beginPath(); x.arc(X, Y, 7 * u, 0, 7); x.fill(); x.restore();
}
function tape(x, u, X, Y, w, rot) { x.save(); noShadow(x); x.translate(X, Y); x.rotate(rot); x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(-w / 2, -8 * u, w, 16 * u); x.restore(); }
export function shade(hex, amt) { const n = parseInt(hex.slice(1), 16), c = (v) => Math.max(0, Math.min(255, v + amt)); return `rgb(${c(n >> 16)},${c(n >> 8 & 255)},${c(n & 255)})`; }

// image drawn as a sticker: cut-outs keep their own white outline, photos get a white border
function sticker(x, u, img, cx, y, w, maxH, isPhoto) {
  if (!img) return 0;
  const ar = img.height / img.width; let dw = w, dh = w * ar;
  if (dh > maxH) { dh = maxH; dw = dh / ar; }
  x.save(); shadow(x, u, .8);
  if (isPhoto) { const b = 5 * u; x.fillStyle = '#fff'; rr(x, cx - dw / 2 - b, y, dw + b * 2, dh + b * 2, 4 * u); x.fill(); noShadow(x); x.drawImage(img, cx - dw / 2, y + b, dw, dh); dh += b * 2; }
  else x.drawImage(img, cx - dw / 2, y, dw, dh);
  x.restore(); return dh;
}

function stepInfo(g) {
  const tot = g.steps.length, n = Math.min(g.done, tot), fin = tot > 0 && n >= tot;
  return { tot, n, fin, cur: fin ? g.name : (g.steps[n] || g.name), prog: fin ? 'ACHIEVED' : `STEP ${n + 1}/${tot}` };
}
function dateLabel(d) { if (!d) return ''; const t = new Date(d + 'T00:00'); return isNaN(t) ? '' : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(); }
function chipText(g, S) { return [`→ ${g.name}`, S.prog, g.date && !S.fin ? 'BY ' + dateLabel(g.date) : ''].filter(Boolean).join(' · ').toUpperCase(); }

function chip(x, u, cx, y, text, maxW) {
  x.save(); noShadow(x); x.font = F.ui(800, 7.6 * u);
  let t = text; while (x.measureText(t).width > maxW - 12 * u && t.length > 4) t = t.slice(0, -2).trimEnd() + '…';
  const w = x.measureText(t).width + 12 * u, h = 15 * u;
  x.fillStyle = '#1b1b1b'; x.strokeStyle = '#fff'; x.lineWidth = 1.6 * u; rr(x, cx - w / 2, y, w, h, 3 * u); x.fill(); x.stroke();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, cx, y + h / 2 + .4 * u); x.restore(); return h;
}
function banner(x, u, cx, y, text, color, maxW, size = 20) {
  x.save(); const f = fit(x, String(text).toUpperCase(), maxW - 20 * u, F.bold, size * u, 2);
  x.font = F.bold(f.size); const lh = f.size * 1.08, w = Math.max(...f.lines.map(l => x.measureText(l).width)) + 20 * u, h = f.lines.length * lh + 9 * u;
  shadow(x, u, .5); x.fillStyle = color; rr(x, cx - w / 2, y, w, h, 6 * u); x.fill(); noShadow(x);
  x.strokeStyle = '#fff'; x.lineWidth = 3 * u; x.stroke();
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'top'; lines(x, f.lines, cx, y + 5.5 * u, lh); x.restore(); return h;
}
function stamp(x, u, cx, cy) {
  x.save(); noShadow(x); x.translate(cx, cy); x.rotate(-.22); x.font = F.bold(22 * u); x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = x.measureText('ACHIEVED').width + 18 * u; x.strokeStyle = '#1f9d55'; x.lineWidth = 3 * u; rr(x, -w / 2, -16 * u, w, 32 * u, 6 * u); x.stroke();
  x.fillStyle = '#1f9d55'; x.fillText('ACHIEVED', 0, 1 * u); x.restore();
}

// ---- sticker styles. Each draws downward from (0,0) = top-center and returns {w,h}
const STYLES = {
  banner(x, u, g, img, isPhoto) {
    const S = stepInfo(g), W = 150 * u; let y = 0;
    const ih = sticker(x, u, img, 0, 0, W, 118 * u, isPhoto); y = ih ? ih - 14 * u : 0;
    y += banner(x, u, 0, y, S.cur, S.fin ? '#1f9d55' : g.color, W * 1.08) + 4 * u;
    y += chip(x, u, 0, y, chipText(g, S), W * 1.1);
    if (S.fin) stamp(x, u, 0, ih * .45 || 20 * u);
    return { w: W * 1.1, h: y };
  },
  pass(x, u, g, img, isPhoto) {
    const S = stepInfo(g), W = 178 * u, H = 104 * u;
    x.save(); shadow(x, u); x.fillStyle = '#fff'; rr(x, -W / 2, 0, W, H, 8 * u); x.fill(); noShadow(x);
    x.save(); rr(x, -W / 2, 0, W, H, 8 * u); x.clip(); x.fillStyle = g.color; x.fillRect(-W / 2, 0, W, 18 * u); x.restore();
    x.fillStyle = '#fff'; x.font = F.ui(800, 7.5 * u); x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('BOARDING PASS', -W / 2 + 9 * u, 9.5 * u);
    x.textAlign = 'right'; x.globalAlpha = .8; x.fillText(g.date ? dateLabel(g.date) : 'DREAM TRIP', W / 2 - 9 * u, 9.5 * u); x.globalAlpha = 1;
    const L = -W / 2 + 54 * u, mw = W / 2 - 9 * u - L; x.textAlign = 'left'; x.textBaseline = 'top';
    const t = fit(x, g.name.toUpperCase(), mw, F.bold, 27 * u, 1, .5); x.fillStyle = '#111'; x.font = F.bold(t.size); x.fillText(t.lines[0], L, 23 * u);
    x.fillStyle = S.fin ? '#1f9d55' : g.color; const nf = fit(x, S.fin ? 'ACHIEVED' : 'NOW: ' + S.cur, mw, (p) => F.ui(800, p), 9.5 * u, 2, .7);
    x.font = F.ui(800, nf.size); lines(x, nf.lines, L, 56 * u, nf.size * 1.15);
    x.fillStyle = '#888'; x.font = F.ui(600, 7 * u); x.fillText(`${S.prog} · GATE ${S.n + 1}`, L, 80 * u);
    x.fillStyle = '#111'; const R = rng(g.name.length * 31 + 3); for (let bx = L; bx < W / 2 - 9 * u;) { const bw = (R() < .5 ? 1 : 2) * u; x.fillRect(bx, 89 * u, bw, 9 * u); bx += bw + (R() < .5 ? 1.2 : 2.4) * u; }
    x.restore();
    if (img) { x.save(); x.translate(-W / 2 + 26 * u, 40 * u); x.rotate(-.12); sticker(x, u, img, 0, 0, 62 * u, 70 * u, isPhoto); x.restore(); }
    if (S.fin) stamp(x, u, 20 * u, H / 2);
    return { w: W, h: H };
  },
  screen(x, u, g, img, isPhoto) {
    const S = stepInfo(g), W = 160 * u, H = 66 * u;
    x.save(); shadow(x, u); x.fillStyle = '#111'; rr(x, -W / 2, 0, W, H, 9 * u); x.fill(); noShadow(x); x.strokeStyle = '#fff'; x.lineWidth = 3 * u; x.stroke();
    const ag = x.createLinearGradient(-W / 2, 0, -W / 2 + 30 * u, 30 * u); ag.addColorStop(0, g.color); ag.addColorStop(1, '#ffb703');
    x.fillStyle = ag; x.beginPath(); x.arc(-W / 2 + 20 * u, 21 * u, 11 * u, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'top'; x.font = F.ui(800, 8.5 * u);
    const nm = fit(x, g.name, W - 100 * u, (p) => F.ui(800, p), 8.5 * u, 1, .7); x.font = F.ui(800, nm.size); x.fillText(nm.lines[0], -W / 2 + 37 * u, 13 * u);
    x.globalAlpha = .6; x.font = F.ui(600, 7 * u); x.fillText(S.prog, -W / 2 + 37 * u, 25 * u); x.globalAlpha = 1;
    const bw = W - 22 * u; x.fillStyle = 'rgba(255,255,255,.15)'; rr(x, -bw / 2, 44 * u, bw, 6 * u, 3 * u); x.fill();
    x.fillStyle = S.fin ? '#1f9d55' : g.color; rr(x, -bw / 2, 44 * u, Math.max(6 * u, bw * (S.n / Math.max(1, S.tot))), 6 * u, 3 * u); x.fill();
    x.restore();
    if (img) sticker(x, u, img, W / 2 - 30 * u, -26 * u, 64 * u, 58 * u, isPhoto);
    let y = H - 6 * u; y += banner(x, u, 0, y, S.cur, S.fin ? '#1f9d55' : g.color, W * 1.05, 17) + 4 * u;
    y += chip(x, u, 0, y, chipText(g, S), W * 1.05);
    if (S.fin) stamp(x, u, 0, H / 2);
    return { w: W, h: y };
  },
  note(x, u, g, img, isPhoto) {
    const S = stepInfo(g), W = 140 * u, H = 136 * u;
    x.save(); shadow(x, u); x.fillStyle = noteColor(g.color); x.fillRect(-W / 2, 0, W, H); noShadow(x);
    x.fillStyle = '#26301f'; x.textAlign = 'center'; x.textBaseline = 'top';
    x.font = F.ui(800, 7 * u); x.globalAlpha = .55; x.fillText(S.prog, 0, 14 * u); x.globalAlpha = 1;
    const f = fit(x, S.cur, W - 22 * u, F.hand, 25 * u, 3, .5); x.font = F.hand(f.size); lines(x, f.lines, 0, 26 * u, f.size * 1.02);
    x.font = F.ui(700, 7.5 * u); x.globalAlpha = .7; const tl = fit(x, '→ ' + g.name + (g.date && !S.fin ? ' · by ' + dateLabel(g.date) : ''), W - 18 * u, (p) => F.ui(700, p), 7.5 * u, 2, .7);
    x.font = F.ui(700, tl.size); lines(x, tl.lines, 0, H - 12 * u - tl.lines.length * tl.size * 1.2 + tl.size * .2, tl.size * 1.2); x.globalAlpha = 1;
    x.restore(); pin(x, u, 0, 3 * u, g.color);
    if (img) { x.save(); x.translate(W / 2 - 14 * u, H - 30 * u); x.rotate(.15); sticker(x, u, img, 0, 0, 46 * u, 46 * u, isPhoto); x.restore(); }
    if (S.fin) stamp(x, u, 0, H / 2);
    return { w: W, h: H };
  },
  polaroid(x, u, g, img, isPhoto) {
    const S = stepInfo(g), W = 138 * u, P = 9 * u, ph = W - P * 2;
    x.save(); shadow(x, u); x.fillStyle = '#fff'; x.fillRect(-W / 2, 0, W, ph + P + 40 * u); noShadow(x);
    x.fillStyle = '#e9e6df'; x.fillRect(-W / 2 + P, P, ph, ph);
    if (img) { x.save(); x.beginPath(); x.rect(-W / 2 + P, P, ph, ph); x.clip();
      const k = isPhoto ? Math.max(ph / img.width, ph / img.height) : Math.min(ph / img.width, ph / img.height) * .92, dw = img.width * k, dh = img.height * k;
      x.drawImage(img, -dw / 2, P + (ph - dh) / 2, dw, dh); x.restore(); }
    x.fillStyle = '#222'; x.textAlign = 'center'; x.textBaseline = 'top';
    const f = fit(x, S.cur, W - 16 * u, F.hand, 19 * u, 2, .55); x.font = F.hand(f.size); lines(x, f.lines, 0, ph + P + 5 * u, f.size * 1);
    x.restore(); tape(x, u, 0, 0, 52 * u, -.06);
    // corner badge like "UNTIL 15 JUN 2027"
    const badge = S.fin ? 'DONE!' : g.date ? 'UNTIL ' + dateLabel(g.date) : S.prog;
    x.save(); x.translate(W / 2 - 22 * u, ph - 6 * u); x.rotate(-.08); x.font = F.ui(800, 7 * u);
    const lines2 = wrap(x, badge, 46 * u), bh = lines2.length * 9 * u + 8 * u, bw = Math.max(...lines2.map(l => x.measureText(l).width)) + 12 * u;
    x.fillStyle = '#111'; x.strokeStyle = '#fff'; x.lineWidth = 2 * u; rr(x, -bw / 2, 0, bw, bh, 4 * u); x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'top'; lines(x, lines2, 0, 4.5 * u, 9 * u); x.restore();
    const h = ph + P + 40 * u; let y = h + 4 * u; y += chip(x, u, 0, y, '→ ' + g.name.toUpperCase(), W);
    if (S.fin) stamp(x, u, 0, ph / 2);
    return { w: W, h: y };
  },
};
export const STYLE_NAMES = { banner: 'Sticker + banner', pass: 'Boarding pass', screen: 'Social card', note: 'Sticky note', polaroid: 'Polaroid' };
const NOTE_COLORS = ['#fff59d', '#c8f2b8', '#ffd6e0', '#cfe8ff', '#ffe0b2'];
function noteColor(c) { let h = 0; for (const ch of c) h += ch.charCodeAt(0); return NOTE_COLORS[h % NOTE_COLORS.length]; }

function quoteNote(x, u, q, lang) {
  const W = 150 * u, bn = /[\u0980-\u09FF]/.test(q.t);
  x.save(); x.textAlign = 'center'; x.textBaseline = 'top';
  const font = bn ? (p) => `${p}px Galada, "Hind Siliguri", cursive` : F.hand;
  const f = fit(x, `“${q.t}”`, W - 22 * u, font, (bn ? 17 : 19) * u, 6, .5);
  const H = Math.max(110 * u, 30 * u + f.lines.length * f.size * (bn ? 1.25 : 1.02) + 22 * u);
  shadow(x, u); x.fillStyle = '#fff59d'; x.fillRect(-W / 2, 0, W, H); noShadow(x);
  x.fillStyle = '#3b3205'; x.font = font(f.size); lines(x, f.lines, 0, 20 * u, f.size * (bn ? 1.25 : 1.02));
  x.font = F.ui(800, 6.5 * u); x.globalAlpha = .55; x.fillText(('TODAY\'S FUEL' + (q.a ? ' · ' + q.a : '')).toUpperCase(), 0, H - 14 * u); x.globalAlpha = 1;
  x.restore(); pin(x, u, 0, 4 * u, '#d62828');
  return { w: W, h: H };
}

/**
 * Draw the whole board.
 * opts: { images: Map(key->img), quote:{t,a}, lockPreview, selected, showSafe, cpu (export: CPU canvases survive the app going to the background) }
 * returns hit boxes [{id, x, y, r, s, w, h}] in canvas pixels for drag & select.
 */
export function renderBoard(ctx, W, H, st, opts = {}) {
  const u = unit(W, H), hits = [], [sT, sB] = safe(W, H);
  ctx.save(); ctx.textBaseline = 'top';
  ctx.drawImage(background(st.theme, W, H, opts.cpu), 0, 0);
  if (st.year?.on && st.year.text) {
    const T = THEMES[st.theme] || THEMES.cork; ctx.save(); ctx.font = F.bold(40 * u); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.lineWidth = 6 * u; ctx.strokeStyle = T.ink === '#fff' || T.ink === '#f4f1e6' ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.6)';
    const y = st.year.y * H; ctx.strokeText(st.year.text, W / 2, y); ctx.fillStyle = T.ink; ctx.fillText(st.year.text, W / 2, y); ctx.restore();
  }
  const items = st.goals.map(g => ({ id: g.id, z: g.z || 0, g }));
  if (st.quote.on && opts.quote) items.push({ id: 'quote', z: st.quote.z || 0, q: true });
  items.sort((a, b) => a.z - b.z);
  for (const it of items) {
    const p = it.q ? st.quote : it.g;
    ctx.save(); ctx.translate(p.x * W, p.y * H); ctx.rotate((p.r || 0) * Math.PI / 180); ctx.scale(p.s || 1, p.s || 1);
    let box;
    if (it.q) box = quoteNote(ctx, u, opts.quote, st.quote.lang === 'bn' || (st.quote.lang === 'mix' && opts.quote.bn) ? 'bn' : 'en');
    else {
      const g = it.g, key = g.imgs?.[Math.min(g.done, g.steps.length - 1)] || g.imgs?.find(Boolean) || '';
      const img = key ? opts.images?.get(key) : null;
      box = (STYLES[g.style] || STYLES.banner)(ctx, u, g, img, !!img?.isPhoto);
    }
    if (opts.selected === it.id) { ctx.save(); noShadow(ctx); ctx.setLineDash([6 * u, 4 * u]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u / (p.s || 1); ctx.strokeRect(-box.w / 2 - 6 * u, -8 * u, box.w + 12 * u, box.h + 14 * u); ctx.restore(); }
    ctx.restore();
    hits.push({ id: it.id, x: p.x * W, y: p.y * H, r: (p.r || 0) * Math.PI / 180, s: p.s || 1, w: box.w + 12 * u, h: box.h + 14 * u, oy: -8 * u });
  }
  if (opts.showSafe) {
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, W, sT * H); ctx.fillRect(0, H * (1 - sB), W, H * sB);
    ctx.setLineDash([8 * u, 6 * u]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5 * u;
    ctx.beginPath(); ctx.moveTo(0, sT * H); ctx.lineTo(W, sT * H); ctx.moveTo(0, H * (1 - sB)); ctx.lineTo(W, H * (1 - sB)); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = F.ui(700, 9 * u); ctx.textAlign = 'center'; ctx.fillText(W > H ? 'TOP BAR · keep stickers below' : 'CLOCK AREA · keep stickers below', W / 2, sT * H - 16 * u); ctx.restore();
  }
  if (opts.lockPreview && H > W) glassClock(ctx, W, H, u, THEMES[st.theme] || THEMES.cork); // PREVIEW ONLY: the phone draws its own clock
  ctx.restore();
  return hits;
}

// liquid-glass lock clock: the board behind is magnified + blurred inside the digits, with a bright rim
function glassClock(ctx, W, H, u, T) {
  // light boards get a tinted glass so the time stays readable
  const hex = T.bg[0].slice(1), lum = (parseInt(hex.slice(0, 2), 16) * .3 + parseInt(hex.slice(2, 4), 16) * .59 + parseInt(hex.slice(4, 6), 16) * .11) / 255, light = lum > .7;
  const tintRGB = light ? T.ink.slice(1).match(/../g).map(h => parseInt(h, 16)).join(',') : '255,255,255';
  const d = new Date(), t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }).replace(/\s/g, '');
  const date = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const glass = (y0, h, paint, tint) => { // paint(g) draws the white mask shape into an offscreen band
    const g = document.createElement('canvas').getContext('2d'); g.canvas.width = W; g.canvas.height = h; paint(g);
    g.globalCompositeOperation = 'source-in'; g.filter = `blur(${5 * u}px) brightness(1.25) saturate(1.3)`;
    g.drawImage(ctx.canvas, -W * .04, h / 2 - 1.08 * (y0 + h / 2), W * 1.08, H * 1.08); g.filter = 'none';
    g.globalCompositeOperation = 'source-atop'; const tg = g.createLinearGradient(0, 0, 0, h); tg.addColorStop(0, `rgba(${tintRGB},${light ? tint + .25 : tint})`); tg.addColorStop(1, `rgba(${tintRGB},${light ? .35 : .04})`); g.fillStyle = tg; g.fillRect(0, 0, W, h);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 22 * u; ctx.shadowOffsetY = 8 * u; ctx.drawImage(g.canvas, 0, y0); ctx.restore();
  };
  const rim = (g, y0, h) => { const r = g.createLinearGradient(0, y0, 0, y0 + h); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(.55, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,.6)'); return r; };
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  // date in a glass pill
  ctx.font = F.ui(600, 12 * u); const pw = ctx.measureText(date).width + 26 * u, ph = 24 * u, py = H * .07;
  glass(py, ph, g => { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(W / 2 - pw / 2, 0, pw, ph, ph / 2); g.fill(); }, .35);
  ctx.strokeStyle = rim(ctx, py, ph); ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.roundRect(W / 2 - pw / 2, py, pw, ph, ph / 2); ctx.stroke();
  ctx.fillStyle = light ? T.ink : 'rgba(255,255,255,.96)'; ctx.shadowColor = light ? 'transparent' : 'rgba(0,0,0,.3)'; ctx.shadowBlur = 6 * u; ctx.fillText(date, W / 2, py + 6 * u); ctx.shadowColor = 'transparent';
  // big fluid digits
  const fs = 92 * u, ty = H * .105, font = F.ui(800, fs);
  glass(ty, fs * 1.15, g => { g.font = font; g.textAlign = 'center'; g.textBaseline = 'top'; g.letterSpacing = `${-3 * u}px`; g.fillStyle = '#fff'; g.fillText(t, W / 2, 0); }, .5);
  ctx.font = font; ctx.letterSpacing = `${-3 * u}px`; ctx.lineJoin = 'round'; ctx.strokeStyle = rim(ctx, ty, fs); ctx.lineWidth = 1.6 * u; ctx.strokeText(t, W / 2, ty);
  ctx.restore();
}

// point in canvas px -> which item (top-most first)
export function hitTest(hits, px, py) {
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i], dx = px - h.x, dy = py - h.y, c = Math.cos(-h.r), s = Math.sin(-h.r);
    const lx = (dx * c - dy * s) / h.s, ly = (dx * s + dy * c) / h.s;
    if (lx >= -h.w / 2 && lx <= h.w / 2 && ly >= h.oy && ly <= h.oy + h.h) return h.id;
  }
  return null;
}

export async function fontsReady() {
  await Promise.all(['20px Anton', '700 20px Caveat', '400 20px "UV Inter"', '800 20px "UV Inter"', '20px Galada', '700 20px "Hind Siliguri"'].map(f => document.fonts.load(f, f.includes('Galada') || f.includes('Hind') ? 'অ' : 'A').catch(() => {})));
}
