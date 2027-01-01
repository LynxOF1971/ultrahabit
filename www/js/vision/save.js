// vision-save.html: opened in Chrome by the app (vision.js → openInBrowser), because the current APK
// can't save files. The board comes in the #fragment (never sent to any server), is drawn here
// the same way as in the app, and downloads as a PNG that shows up in Gallery.
import { renderBoard, fontsReady } from './render.js';
import { LIBRARY, quoteFor, dayNumber } from './data.js';

const $ = (id) => document.getElementById(id);
const fail = (m) => {
  $('head').textContent = 'Could not open your board';
  $('note').textContent = m;
};

async function unpack(hash) {
  const b64 = hash.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  return JSON.parse(text);
}
const load = (src, isPhoto) =>
  new Promise((res) => {
    const i = new Image();
    i.onload = () => res(Object.assign(i, { isPhoto }));
    i.onerror = () => res(null);
    i.src = src;
  });

async function main() {
  let o;
  try {
    o = await unpack(location.hash.slice(1));
    if (!o?.b || !Array.isArray(o.b.goals) || o.b.goals.length > 40) throw 0;
  } catch {
    return fail('Open it again from UltraHabit → Vision board → Save.');
  }
  history.replaceState(null, '', location.pathname); // keep the board out of the address bar
  const st = o.b, photos = o.p || {};
  const W = Math.min(4000, Math.max(300, Number(o.w) || 1080)), H = Math.min(4000, Math.max(300, Number(o.h) || 2400));
  const images = new Map();
  const keys = new Set(st.goals.flatMap((g) => (Array.isArray(g.imgs) ? g.imgs : [])).filter((k) => typeof k === 'string'));
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'vision/fonts.css' });
  const fonts = new Promise((r) => { link.onload = link.onerror = r; document.head.append(link); }).then(fontsReady);
  await Promise.all([
    fonts,
    ...[...keys].map(async (k) => {
      const l = LIBRARY.find((x) => x.key === k), p = photos[k];
      const img = l ? await load(l.src, l.photo) : typeof p?.d === 'string' && /^data:image\/(jpeg|png);base64,/.test(p.d) ? await load(p.d, !!p.photo) : null;
      images.set(k, img);
    }),
  ]);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  try {
    renderBoard(c.getContext('2d'), W, H, st, { images, quote: quoteFor(st.quote?.lang, Number(o.day) || dayNumber()), cpu: true });
  } catch {
    return fail('Something in the board could not be drawn.');
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (!blob) return fail('Your phone ran out of memory. Close other apps and try again.');
  const url = URL.createObjectURL(blob), pic = $('pic'), dl = $('dl');
  pic.onload = () => pic.classList.add('in');
  pic.src = dl.href = url;
  dl.hidden = false;
  $('head').textContent = 'Your vision board';
  $('note').textContent = 'Saved to Downloads, so it shows in your Gallery. Open it there → ⋮ → Set as wallpaper.';
  dl.click(); // starts the download at once; the button is there to save it again
}
main();
