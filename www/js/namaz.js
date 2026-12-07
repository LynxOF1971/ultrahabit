// Namaz: the five daily prayer times, worked out on this phone from your location (no
// internet), which prayers you've prayed, and the alerts (js/notify.js) at each time.
//
// Times use the usual sun-angle method: Fajr and Isha when the sun is a set angle below the
// horizon (the angles depend on the calculation method), Dhuhr just after noon, Asr when a
// shadow is once (or, Hanafi, twice) an object's length plus its noon shadow, Maghrib at sunset.
// Saved on this phone:
//   { lat, lng, place, method, asr: 'standard' | 'hanafi', alerts, nudge, prayed: { 'YYYY-MM-DD': [5 × bool] } }

const KEY = 'ultrahabit-namaz';

export const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export const METHODS = {
  mwl: { name: 'Muslim World League', fajr: 18, isha: 17 },
  karachi: { name: 'Karachi (Univ. of Islamic Sciences)', fajr: 18, isha: 18 },
  isna: { name: 'North America (ISNA)', fajr: 15, isha: 15 },
  egypt: { name: 'Egyptian Authority', fajr: 19.5, isha: 17.5 },
  makkah: { name: 'Umm al-Qura, Makkah', fajr: 18.5, ishaMinutes: 90 },
  singapore: { name: 'Singapore / Malaysia / Indonesia', fajr: 20, isha: 18 },
  turkey: { name: 'Turkey (Diyanet)', fajr: 18, isha: 17 },
};

// Cities to pick from when location is off. [name, lat, lng]
export const CITIES = [
  ['Dhaka', 23.8103, 90.4125], ['Chattogram', 22.3569, 91.7832], ['Sylhet', 24.8949, 91.8687], ['Rajshahi', 24.3745, 88.6042],
  ['Khulna', 22.8456, 89.5403], ['Karachi', 24.8607, 67.0011], ['Lahore', 31.5204, 74.3587], ['Islamabad', 33.6844, 73.0479],
  ['Delhi', 28.6139, 77.209], ['Mumbai', 19.076, 72.8777], ['Kolkata', 22.5726, 88.3639], ['Makkah', 21.3891, 39.8579],
  ['Madinah', 24.5247, 39.5692], ['Riyadh', 24.7136, 46.6753], ['Dubai', 25.2048, 55.2708], ['Doha', 25.2854, 51.531],
  ['Kuwait City', 29.3759, 47.9774], ['Istanbul', 41.0082, 28.9784], ['Cairo', 30.0444, 31.2357], ['Kuala Lumpur', 3.139, 101.6869],
  ['Jakarta', -6.2088, 106.8456], ['Singapore', 1.3521, 103.8198], ['London', 51.5072, -0.1276], ['Paris', 48.8566, 2.3522],
  ['Berlin', 52.52, 13.405], ['New York', 40.7128, -74.006], ['Toronto', 43.6532, -79.3832], ['Sydney', -33.8688, 151.2093],
];

// The usual method and Asr for a city in the list.
export function methodForCity(name) {
  if (/Dhaka|Chattogram|Sylhet|Rajshahi|Khulna|Karachi|Lahore|Islamabad|Delhi|Mumbai|Kolkata/.test(name)) return { method: 'karachi', asr: 'hanafi' };
  if (/Makkah|Madinah|Riyadh|Kuwait|Doha|Dubai/.test(name)) return { method: 'makkah', asr: 'standard' };
  if (/Cairo/.test(name)) return { method: 'egypt', asr: 'standard' };
  if (/Istanbul/.test(name)) return { method: 'turkey', asr: 'hanafi' };
  if (/Kuala Lumpur|Jakarta|Singapore/.test(name)) return { method: 'singapore', asr: 'standard' };
  if (/New York|Toronto/.test(name)) return { method: 'isna', asr: 'standard' };
  return { method: 'mwl', asr: 'standard' };
}

// A sensible method for where the phone's clock says you are.
function guessMethod() {
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {}
  if (/Dhaka|Karachi|Kolkata|Calcutta|Kabul/.test(tz)) return { method: 'karachi', asr: 'hanafi', city: tz.includes('Dhaka') ? 'Dhaka' : tz.includes('Karachi') ? 'Karachi' : null };
  if (/^America\//.test(tz)) return { method: 'isna', asr: 'standard' };
  if (/Cairo/.test(tz)) return { method: 'egypt', asr: 'standard', city: 'Cairo' };
  if (/Riyadh/.test(tz)) return { method: 'makkah', asr: 'standard', city: 'Riyadh' };
  if (/Kuala_Lumpur|Singapore|Jakarta/.test(tz)) return { method: 'singapore', asr: 'standard' };
  if (/Istanbul/.test(tz)) return { method: 'turkey', asr: 'hanafi', city: 'Istanbul' };
  return { method: 'mwl', asr: 'standard' };
}

export function load() {
  let s = null;
  try {
    s = JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {}
  if (!s) {
    const g = guessMethod();
    const c = g.city ? CITIES.find((x) => x[0] === g.city) : null;
    s = { lat: c ? c[1] : null, lng: c ? c[2] : null, place: c ? c[0] : '', method: g.method, asr: g.asr, alerts: true, nudge: true, prayed: {} };
  }
  if (!METHODS[s.method]) s.method = 'mwl';
  s.prayed = s.prayed || {};
  return s;
}

function save(s) {
  // keep 60 days of history
  const days = Object.keys(s.prayed).sort();
  while (days.length > 60) delete s.prayed[days.shift()];
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export function update(patch) {
  const s = { ...load(), ...patch };
  save(s);
  return s;
}

export const hasPlace = (s = load()) => typeof s.lat === 'number' && typeof s.lng === 'number';

// ── Astronomy ──

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const fix = (a, b) => ((a % b) + b) % b;

// Sun declination and equation of time for a Julian date.
function sun(jd) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g)), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = fix(deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15, 24);
  return { decl: deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L)))), eqt: q / 15 - RA };
}

function julian(y, m, d) {
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

// Times for one day as Date objects: { fajr, sunrise, dhuhr, asr, maghrib, isha }.
export function timesFor(dayStr, s = load()) {
  if (!hasPlace(s)) return null;
  const [y, m, d] = dayStr.split('-').map(Number);
  const tz = -new Date(y, m - 1, d, 12).getTimezoneOffset() / 60;
  const lat = s.lat, lng = s.lng;
  const jd = julian(y, m, d) - lng / (15 * 24);
  const method = METHODS[s.method] || METHODS.mwl;

  const noon = (t) => fix(12 - sun(jd + t).eqt, 24);
  const angleTime = (angle, t, before) => {
    const { decl } = sun(jd + t);
    const cos = (-Math.sin(rad(angle)) - Math.sin(rad(decl)) * Math.sin(rad(lat))) / (Math.cos(rad(decl)) * Math.cos(rad(lat)));
    if (cos > 1 || cos < -1) return NaN; // the sun never gets that low (far north/south in summer)
    const T = deg(Math.acos(cos)) / 15;
    return noon(t) + (before ? -T : T);
  };
  const asrTime = (factor, t) => {
    const { decl } = sun(jd + t);
    const angle = -deg(Math.atan(1 / (factor + Math.tan(rad(Math.abs(lat - decl))))));
    return angleTime(angle, t, false);
  };

  // first guess at each time (as a fraction of the day), then one refinement
  let h = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v / 24]));
    h = {
      fajr: angleTime(method.fajr, p.fajr, true),
      sunrise: angleTime(0.833, p.sunrise, true),
      dhuhr: noon(p.dhuhr),
      asr: asrTime(s.asr === 'hanafi' ? 2 : 1, p.asr),
      maghrib: angleTime(0.833, p.maghrib, false),
      isha: method.ishaMinutes ? NaN : angleTime(method.isha, p.isha, false),
    };
    if (method.ishaMinutes) h.isha = h.maghrib + method.ishaMinutes / 60;
  }
  // Far from the equator in summer Fajr/Isha may not exist: use a seventh of the night.
  const night = 24 - (h.maghrib - h.sunrise);
  if (Number.isNaN(h.fajr)) h.fajr = h.sunrise - night / 7;
  if (Number.isNaN(h.isha)) h.isha = h.maghrib + night / 7;

  const toDate = (hours, plusMin = 0) => {
    const local = hours + tz - lng / 15;
    const ms = Math.round(local * 60 + plusMin) * 60000; // whole minutes
    return new Date(new Date(y, m - 1, d, 0, 0, 0, 0).getTime() + ms);
  };
  return {
    fajr: toDate(h.fajr),
    sunrise: toDate(h.sunrise),
    dhuhr: toDate(h.dhuhr, 1), // a minute after noon, to be safe
    asr: toDate(h.asr),
    maghrib: toDate(h.maghrib, 1),
    isha: toDate(h.isha),
  };
}

// The five prayers of a day: [{ i, name, at }]. Friday's Dhuhr is Jumu'ah.
export function prayersFor(dayStr, s = load()) {
  const t = timesFor(dayStr, s);
  if (!t) return [];
  const friday = new Date(`${dayStr}T12:00:00`).getDay() === 5;
  return [t.fajr, t.dhuhr, t.asr, t.maghrib, t.isha].map((at, i) => ({ i, name: i === 1 && friday ? "Jumu'ah" : PRAYERS[i], at }));
}

export const sunriseFor = (dayStr, s = load()) => timesFor(dayStr, s)?.sunrise || null;

// The prayer whose time it is now (from its time until the next one), or null before Fajr / after sunrise until Dhuhr.
export function current(dayStr, now = new Date(), s = load()) {
  const list = prayersFor(dayStr, s);
  if (!list.length) return null;
  const sunrise = sunriseFor(dayStr, s);
  for (let k = list.length - 1; k >= 0; k--) {
    if (now >= list[k].at) {
      if (k === 0 && sunrise && now >= sunrise) return null; // Fajr ends at sunrise
      return list[k];
    }
  }
  return null;
}

// The next prayer from now: { i, name, at, day } (tomorrow's Fajr after Isha).
export function next(dayStr, tomorrowStr, now = new Date(), s = load()) {
  const found = prayersFor(dayStr, s).find((p) => p.at > now);
  if (found) return { ...found, day: dayStr };
  const f = prayersFor(tomorrowStr, s)[0];
  return f ? { ...f, day: tomorrowStr } : null;
}

// ── Prayed or not ──

export const prayedOn = (day, s = load()) => (s.prayed[day] || [false, false, false, false, false]).slice(0, 5);

export function setPrayed(day, i, value = true) {
  const s = load();
  const list = prayedOn(day, s);
  list[i] = value;
  s.prayed[day] = list;
  save(s);
  return list;
}

// Days in a row with all five prayed (today counts once it's complete; an unfinished today doesn't break it).
export function streak(today, addDays, s = load()) {
  let n = 0;
  let day = today;
  if (!prayedOn(day, s).every(Boolean)) day = addDays(day, -1);
  while (prayedOn(day, s).every(Boolean)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

// "4:52 AM" in the phone's own clock format
export const clock = (date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// "1h 20m", "12m", "45s"
export function until(date, now = new Date()) {
  const s = Math.max(0, Math.round((date - now) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`;
}

// Gentle reminders shown with the alerts and on the Namaz screen.
export const MESSAGES = [
  'Allah is always watching you. Leave the phone, make wudu and pray.',
  'Allah sees you, even when no one else does.',
  'He is with you wherever you are. (Qur’an 57:4)',
  'Nothing on this screen is more important than this meeting with your Lord.',
  'Your prayer is waiting. A few minutes for the One who gave you the whole day.',
];

// For js/notify.js: the alert at each prayer time and, if on, a nudge 25 min later
// for prayers not marked as prayed yet. [{ at, title, body, kind, day, prayer }]
export function plan(days, now = new Date(), s = load()) {
  if (!s.alerts || !hasPlace(s)) return [];
  const out = [];
  for (const day of days) {
    const done = prayedOn(day, s);
    for (const p of prayersFor(day, s)) {
      if (p.at > now && !done[p.i])
        out.push({ at: p.at, kind: 'azan', day, prayer: p.i, title: `🕌 ${p.name} · ${clock(p.at)}`, body: `It's time for ${p.name}. ${MESSAGES[0]}` });
      const nudgeAt = new Date(p.at.getTime() + 25 * 60000);
      if (s.nudge && nudgeAt > now && !done[p.i])
        out.push({ at: nudgeAt, kind: 'nudge', day, prayer: p.i, title: `Have you prayed ${p.name}?`, body: 'Allah is always watching you. Tap Prayed once you have, or pray now.' });
    }
  }
  return out;
}
