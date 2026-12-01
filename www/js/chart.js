// Consistency graph: your points per day as a glowing gradient curve,
// with the top-ranked member as a quiet grey dashed line to measure against.
import { scoreDays } from './scoring.js';
import { addDays } from './dates.js';

// Points for each of the last `n` days (oldest first), 0 on days with no tasks.
// rows: [{ d, total, done }] for one person.
export function dailySeries(rows, today, n) {
  const byDay = new Map(scoreDays(rows, today).map((x) => [x.d, x]));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const day = byDay.get(d);
    out.push({ d, points: day ? day.points : 0, done: day ? day.done : 0 });
  }
  return out;
}

// Smooth curve through the points that never overshoots (monotone cubic, Fritsch–Carlson).
export function smoothPath(pts) {
  const n = pts.length;
  if (n < 2) return n ? `M${pts[0][0]},${pts[0][1]}` : '';
  const dx = [], dy = [], m = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    dy.push(pts[i + 1][1] - pts[i][1]);
    m.push(dy[i] / dx[i]);
  }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = t[i + 1] = 0;
      continue;
    }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
    if (h > 9) {
      const k = 3 / Math.sqrt(h);
      t[i] = k * a * m[i];
      t[i + 1] = k * b * m[i];
    }
  }
  const f = (v) => Math.round(v * 10) / 10;
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3;
    d += ` C${f(x0 + h)},${f(y0 + t[i] * h)} ${f(x1 - h)},${f(y1 - t[i + 1] * h)} ${f(x1)},${f(y1)}`;
  }
  return d;
}

const W = 340, H = 150, PAD_X = 10, PAD_TOP = 18, PAD_BOTTOM = 8;

// mine / top: points for finished days (same length). live: today's points so far, or null.
// Returns an SVG string.
export function chartSvg({ mine, top = null, live = null, id = 'c' }) {
  const all = [...mine, ...(top || []), ...(live == null ? [] : [live])];
  const lo = Math.min(0, ...all);
  const hi = Math.max(10, ...all);
  const slots = mine.length + (live == null ? 0 : 1);
  const x = (i) => PAD_X + (i * (W - PAD_X * 2)) / Math.max(1, slots - 1);
  const y = (v) => PAD_TOP + (1 - (v - lo) / (hi - lo)) * (H - PAD_TOP - PAD_BOTTOM);
  const minePts = mine.map((v, i) => [x(i), y(v)]);
  const line = smoothPath(minePts);
  const area = `${line} L${x(mine.length - 1)},${H} L${x(0)},${H} Z`;
  const [lx, ly] = minePts[minePts.length - 1];
  const [ex, ey] = live == null ? [lx, ly] : [x(mine.length), y(live)];
  // today, still in progress: a dotted lime segment from yesterday to the live dot
  const liveSeg =
    live == null
      ? ''
      : `<path d="M${lx},${ly} C${lx + (ex - lx) / 2},${ly} ${lx + (ex - lx) / 2},${ey} ${ex},${ey}" class="chart-live"/>`;
  let topLine = '';
  if (top) {
    const tp = top.map((v, i) => [x(i), y(v)]);
    const [tx, ty] = tp[tp.length - 1];
    topLine = `<path d="${smoothPath(tp)}" class="chart-top"/><circle cx="${tx}" cy="${ty}" r="3.5" class="chart-top-dot"/>`;
  }
  const zero = lo < 0 ? `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="chart-zero"/>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-stroke" x1="0" x2="${W}" y1="0" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#f6c7c4"/>
        <stop offset="0.38" stop-color="#3b82f6"/>
        <stop offset="0.62" stop-color="#2bb6a3"/>
        <stop offset="0.85" style="stop-color:var(--green)"/>
        <stop offset="1" style="stop-color:var(--accent-hi)"/>
      </linearGradient>
      <linearGradient id="${id}-fade" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0.75"/>
        <stop offset="1" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
      <mask id="${id}-mask"><rect x="0" y="0" width="${W}" height="${H}" fill="url(#${id}-fade)"/></mask>
      <filter id="${id}-glow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
    </defs>
    ${zero}
    <path d="${area}" fill="url(#${id}-stroke)" mask="url(#${id}-mask)" class="chart-area"/>
    ${topLine}
    <path d="${line}" class="chart-glow" stroke="url(#${id}-stroke)" filter="url(#${id}-glow)"/>
    <path d="${line}" class="chart-line" stroke="url(#${id}-stroke)" pathLength="1"/>
    ${liveSeg}
    <circle cx="${ex}" cy="${ey}" r="9" class="chart-dot-glow" filter="url(#${id}-glow)"/>
    <circle cx="${ex}" cy="${ey}" r="6.5" class="chart-dot"/>
  </svg>`;
}

// Days with at least one task done, out of the range.
export const activeDays = (series) => series.filter((s) => s.done > 0).length;
