// Dates are plain 'YYYY-MM-DD' strings in the user's own time zone.
// Comparing them as strings sorts them correctly.

const pad = (n) => String(n).padStart(2, '0');

export function fmt(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parse(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function today() {
  return fmt(new Date());
}

export function addDays(s, n) {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return fmt(d);
}

export function startOfWeek(s) {
  const d = parse(s);
  const mondayOffset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - mondayOffset);
  return fmt(d);
}

export function startOfMonth(s) {
  return s.slice(0, 8) + '01';
}

export function weekday(s) {
  return parse(s).toLocaleDateString(undefined, { weekday: 'long' });
}

export function weekdayShort(s) {
  return parse(s).toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase();
}

export function dayNum(s) {
  return parse(s).getDate();
}

export function longDate(s) {
  return parse(s).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
}

export function shortDate(s) {
  return parse(s).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function monthYear(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export function daysBetween(a, b) {
  return Math.round((parse(b) - parse(a)) / 86400000);
}

export function relativeLabel(s, todayStr) {
  const diff = daysBetween(s, todayStr);
  const base = `${parse(s).toLocaleDateString(undefined, { weekday: 'short' })} ${shortDate(s)}`;
  if (diff === 1) return `Yesterday · ${base}`;
  if (diff > 1) return `${base} · ${diff} days ago`;
  return base;
}
