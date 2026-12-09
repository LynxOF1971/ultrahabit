// Notes: quick notes with lists, checklists and headings, kept on this phone.
//
//   [{ id, title, body, priority, remindAt ('YYYY-MM-DDTHH:MM' or null), repeat ('none'|'daily'|'weekly'),
//      created, touched }]
//
// Smart reminders. Only priority notes remind you; other notes stay quiet.
//   • A priority note with a time pops up at that time (once, every day or every week),
//     with "Done ✓" and "In 1 hour" buttons.
//   • A priority note without a time gets a gentle daily nudge (one note a day, taking turns)
//     at the time picked on the Notes screen, until you un-prioritise or delete it.
//   • While you type, a time in the note ("call Sara tomorrow at 5pm", "in 2 hours",
//     "friday 9:30") is spotted and offered as the reminder with one tap.

const KEY = 'ultrahabit-notes';
const PREFS = 'ultrahabit-notes-prefs';
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function list() {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(r) ? r : [];
  } catch {
    return [];
  }
}

function save(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

export const get = (id) => list().find((n) => n.id === id) || null;

export function create(fields = {}) {
  const n = { id: newId(), title: '', body: '', priority: false, remindAt: null, repeat: 'none', created: Date.now(), touched: Date.now(), ...fields };
  save([n, ...list()]);
  return n;
}

export function update(id, fields) {
  const all = list();
  const n = all.find((x) => x.id === id);
  if (!n) return null;
  Object.assign(n, fields, { touched: Date.now() });
  save(all);
  return n;
}

export function remove(id) {
  save(list().filter((n) => n.id !== id));
}

// Notes with nothing in them aren't worth keeping (an opened-then-closed new note).
export const isEmpty = (n) => !n.title.trim() && !n.body.trim();
export function dropEmpty() {
  const all = list();
  const kept = all.filter((n) => !isEmpty(n));
  if (kept.length !== all.length) save(kept);
}

// Priority first (soonest reminder first), then the most recently changed.
export function sorted(all = list()) {
  const due = (n) => (n.remindAt ? Date.parse(n.remindAt) : Infinity);
  return [...all].sort((a, b) => (b.priority - a.priority) || (a.priority && due(a) - due(b)) || b.touched - a.touched);
}

export const titleOf = (n) => n.title.trim() || n.body.trim().split('\n')[0].replace(/^(#+|•|☐|☑|\d+\.)\s*/, '').slice(0, 60) || 'Untitled';

// ── preferences ──

export function prefs() {
  try {
    return { nudge: true, nudgeAt: '10:00', ...JSON.parse(localStorage.getItem(PREFS) || '{}') };
  } catch {
    return { nudge: true, nudgeAt: '10:00' };
  }
}

export function setPrefs(p) {
  try {
    localStorage.setItem(PREFS, JSON.stringify({ ...prefs(), ...p }));
  } catch {}
}

// ── writing: lists that carry on, and "Clean up" ──

export const BULLET = '•';
export const BOX = '☐';
export const TICK = '☑';
const ITEM = /^(\s*)(\d+)[.)]\s|^(\s*)([•☐☑])\s/;

// Enter pressed at `caret`: { value, caret } with the next list item started,
// or the empty item removed (Enter on an empty item ends the list). null: a normal Enter.
export function continueList(value, caret) {
  const start = value.lastIndexOf('\n', caret - 1) + 1;
  const line = value.slice(start, caret);
  const m = line.match(ITEM);
  if (!m) return null;
  const marker = m[0];
  if (!line.slice(marker.length).trim() && value.slice(caret, value.indexOf('\n', caret) < 0 ? value.length : value.indexOf('\n', caret)).trim() === '') {
    // empty item: end the list
    return { value: value.slice(0, start) + value.slice(caret), caret: start };
  }
  const next = m[2] ? `${m[1]}${Number(m[2]) + 1}. ` : `${m[3]}${m[4] === TICK ? BOX : m[4]} `;
  const v = value.slice(0, caret) + '\n' + next + value.slice(caret);
  return { value: renumber(v), caret: caret + 1 + next.length };
}

// Typing "- ", "* " or "[] " at the start of a line turns into a bullet or a checkbox.
// Looks at the whole line the caret is on, so it works with any keyboard (also word-by-word input).
export function autoMarkers(value, caret) {
  const start = value.lastIndexOf('\n', caret - 1) + 1;
  const line = value.slice(start);
  const m = line.match(/^(\s*)(-|\*|\+|\[ ?\]|\[x\]) /i);
  if (!m) return null;
  const swap = m[2] === '-' || m[2] === '*' || m[2] === '+' ? BULLET : /x/i.test(m[2]) ? TICK : BOX;
  const from = m[0].length, to = m[1].length + 2;
  return { value: value.slice(0, start) + m[1] + swap + ' ' + value.slice(start + from), caret: Math.max(start + to, caret - (from - to)) };
}

// Numbers each run of numbered lines 1, 2, 3… (per indent level).
export function renumber(value) {
  const counters = {};
  return value
    .split('\n')
    .map((l) => {
      const m = l.match(/^(\s*)(\d+)[.)]\s(.*)$/);
      if (!m) {
        if (!/^\s/.test(l) || !l.trim()) for (const k of Object.keys(counters)) delete counters[k];
        return l;
      }
      const lvl = m[1].length;
      for (const k of Object.keys(counters)) if (Number(k) > lvl) delete counters[k];
      counters[lvl] = (counters[lvl] || 0) + 1;
      return `${m[1]}${counters[lvl]}. ${m[3]}`;
    })
    .join('\n');
}

// Toolbar: puts a kind of marker on the lines from selStart to selEnd, or takes it off
// when they all have it already. kind: 'num' | 'bullet' | 'check' | 'head'
export function toggleLines(value, selStart, selEnd, kind) {
  const start = value.lastIndexOf('\n', selStart - 1) + 1;
  let end = value.indexOf('\n', selEnd);
  if (end < 0) end = value.length;
  const lines = value.slice(start, end).split('\n');
  const strip = (l) => l.replace(/^(\s*)(?:\d+[.)]\s|[•☐☑]\s|#{1,2}\s)/, '$1');
  const has = {
    num: (l) => /^\s*\d+[.)]\s/.test(l),
    bullet: (l) => /^\s*•\s/.test(l),
    check: (l) => /^\s*[☐☑]\s/.test(l),
    head: (l) => /^#{1,2}\s/.test(l),
  }[kind];
  const all = lines.every((l) => has(l) || !l.trim());
  let i = 0;
  const out = lines.map((l) => {
    const bare = strip(l);
    if (all) return bare;
    const ind = bare.match(/^\s*/)[0];
    const text = bare.slice(ind.length);
    if (kind === 'head') return `# ${text}`;
    if (!text && lines.length > 1) return bare;
    i++;
    return ind + ({ num: `${i}. `, bullet: `${BULLET} `, check: `${BOX} ` }[kind]) + text;
  });
  const v = renumber(value.slice(0, start) + out.join('\n') + value.slice(end));
  const lineEnd = start + out.join('\n').length;
  return { value: v, caret: lineEnd };
}

// "Clean up": tidy spacing, capital letters at the start of lines and items, real bullets
// and checkboxes, numbered lists in order, no runs of blank lines.
export function beautify(value) {
  const lines = value.replace(/\r/g, '').split('\n').map((l) => {
    let s = l.replace(/\s+$/, '').replace(/\t/g, '  ');
    s = s.replace(/^(\s*)[-*+]\s+/, `$1${BULLET} `).replace(/^(\s*)\[\s?\]\s*/, `$1${BOX} `).replace(/^(\s*)\[x\]\s*/i, `$1${TICK} `);
    s = s.replace(/^(\s*)(\d+)\s*[.)]\s*/, '$1$2. ').replace(/^(#{1,2})\s*/, '$1 ');
    s = s.replace(/^(\s*(?:\d+\.\s|[•☐☑]\s|#{1,2}\s)?)([a-z])/, (_, a, b) => a + b.toUpperCase());
    s = s.replace(/ {2,}/g, (sp, i) => (i === 0 || /^\s*$/.test(s.slice(0, i)) ? sp : ' ')).replace(/\s+([,.!?;:])(?=\s|$|[A-Za-z])/g, '$1').replace(/([,;!?])(?=[A-Za-z])/g, '$1 ');
    s = s.replace(/(^|[\s(])i(?=[\s',.!?]|$)/g, '$1I');
    return s;
  });
  const out = [];
  for (const l of lines) if (l.trim() || (out.length && out[out.length - 1].trim())) out.push(l);
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return renumber(out.join('\n'));
}

// Ticks or unticks the checkbox on line `index`.
export function toggleCheck(value, index) {
  const lines = value.split('\n');
  const l = lines[index];
  if (l == null) return value;
  lines[index] = l.replace(/^(\s*)([☐☑])/, (_, s, b) => s + (b === BOX ? TICK : BOX));
  return lines.join('\n');
}

export function checkCount(body) {
  const total = (body.match(/^\s*[☐☑]\s/gm) || []).length;
  const done = (body.match(/^\s*☑\s/gm) || []).length;
  return { total, done };
}

// ── smart time detection ──

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad2 = (n) => String(n).padStart(2, '0');
export const localISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

// Finds a time in the text. Returns { at: Date, phrase } or null. Times are in the future.
export function detectTime(text, now = new Date()) {
  const s = ' ' + text.toLowerCase().replace(/\s+/g, ' ') + ' ';
  let day = null; // Date at midnight
  let phrase = [];
  let h = null, m = 0;
  let weekday = false;

  // "in 2 hours", "in 30 min", "in 3 days"
  const rel = s.match(/\bin (\d{1,3}|an?|one|two|three|half an?) ?(min(?:ute)?s?|h(?:ou)?rs?|hours?|days?|weeks?)\b/);
  if (rel) {
    const words = { a: 1, an: 1, one: 1, two: 2, three: 3 };
    const n = /^half/.test(rel[1]) ? 0.5 : words[rel[1]] ?? Number(rel[1]);
    const unit = rel[2][0] === 'm' ? 6e4 : rel[2][0] === 'h' ? 36e5 : rel[2][0] === 'd' ? 864e5 : 6048e5;
    const at = new Date(now.getTime() + n * unit);
    if (unit >= 864e5) at.setHours(9, 0, 0, 0);
    at.setSeconds(0, 0);
    return { at, phrase: rel[0].trim() };
  }

  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const plusDays = (k) => new Date(base.getFullYear(), base.getMonth(), base.getDate() + k);
  let mm;
  if ((mm = s.match(/\b(tomorrow|tmrw|tmr)\b/))) (day = plusDays(1)), phrase.push(mm[0]);
  else if ((mm = s.match(/\b(tonight)\b/))) (day = plusDays(0)), (h = 20), phrase.push(mm[0]);
  else if ((mm = s.match(/\b(today)\b/))) (day = plusDays(0)), phrase.push(mm[0]);
  else if ((mm = s.match(/\bnext week\b/))) (day = plusDays(7)), phrase.push(mm[0]);
  else if ((mm = s.match(/\b(?:(?:on|next|this) (sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\b|(sun|mon|tues|wednes|thurs|fri|satur)day\b)/))) {
    const want = DAYS.findIndex((d) => d.startsWith((mm[1] || mm[2]).slice(0, 3)));
    let k = (want - base.getDay() + 7) % 7;
    if (k === 0 && /^next/.test(mm[0])) k = 7;
    day = plusDays(k);
    weekday = true;
    phrase.push(mm[0].trim());
  } else if ((mm = s.match(/\b(\d{1,2})(?:st|nd|rd|th)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?\b/))) {
    const d = Number(mm[1] || mm[4]);
    const mo = MONTHS.indexOf(mm[2] || mm[3]);
    day = new Date(base.getFullYear(), mo, d);
    if (day < base) day = new Date(base.getFullYear() + 1, mo, d);
    phrase.push(mm[0].trim());
  } else if ((mm = s.match(/\b(\d{1,2})\/(\d{1,2})\b/))) {
    const d = Number(mm[1]), mo = Number(mm[2]) - 1;
    if (d >= 1 && d <= 31 && mo >= 0 && mo < 12) {
      day = new Date(base.getFullYear(), mo, d);
      if (day < base) day = new Date(base.getFullYear() + 1, mo, d);
      phrase.push(mm[0].trim());
    }
  }

  // times: "5pm", "5:30 pm", "at 9", "17:00", "noon", "morning", "evening"
  let tm;
  if ((tm = s.match(/\b(\d{1,2})(?::|\.)(\d{2}) ?(am|pm)?\b/)) && Number(tm[1]) < 24 && Number(tm[2]) < 60) {
    h = Number(tm[1]);
    m = Number(tm[2]);
    if (tm[3] === 'pm' && h < 12) h += 12;
    if (tm[3] === 'am' && h === 12) h = 0;
    phrase.push(tm[0].trim());
  } else if ((tm = s.match(/\b(\d{1,2}) ?(am|pm)\b/)) && Number(tm[1]) <= 12) {
    h = Number(tm[1]) % 12 + (tm[2] === 'pm' ? 12 : 0);
    phrase.push(tm[0].trim());
  } else if ((tm = s.match(/\bat (\d{1,2})\b(?! ?(?:%|kg|km|min|days?|pages?))/)) && Number(tm[1]) <= 23) {
    h = Number(tm[1]);
    if (h >= 1 && h <= 7) h += 12; // "at 5" means 5 pm
    phrase.push(tm[0].trim());
  } else if ((tm = s.match(/\b(noon|midday)\b/))) (h = 12), phrase.push(tm[0]);
  else if ((tm = s.match(/\b(morning)\b/))) (h = 9), phrase.push(tm[0]);
  else if ((tm = s.match(/\b(afternoon)\b/))) (h = 15), phrase.push(tm[0]);
  else if ((tm = s.match(/\b(evening)\b/))) (h = 19), phrase.push(tm[0]);

  if (!day && h == null) return null;
  if (!day) {
    day = plusDays(0);
    const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
    if (t <= now) day = plusDays(1);
  }
  if (h == null) h = 9;
  let at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
  if (at <= now && weekday) at = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 7, h, m);
  if (at <= now) return null;
  return { at, phrase: phrase.join(' ') };
}

// "Today 5:00 PM", "Tomorrow 9:00 AM", "Fri 12 Dec, 9:30 AM"
export function whenLabel(at, now = new Date()) {
  const d = at instanceof Date ? at : new Date(at);
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - day0) / 864e5);
  if (diff === 0) return `Today ${t}`;
  if (diff === 1) return `Tomorrow ${t}`;
  if (diff === -1) return `Yesterday ${t}`;
  return `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${t}`;
}

// The next time a note's reminder goes off after `now` (repeats roll forward), or null.
export function nextAt(n, now = new Date()) {
  if (!n.priority || !n.remindAt) return null;
  let at = new Date(n.remindAt);
  if (isNaN(at)) return null;
  const step = n.repeat === 'daily' ? 864e5 : n.repeat === 'weekly' ? 6048e5 : 0;
  if (step) while (at <= now) at = new Date(at.getTime() + step);
  return at > now ? at : null;
}

// "Done ✓" on a reminder: a one-off reminder is finished; a repeating one waits for the next.
export function reminderDone(id) {
  const n = get(id);
  if (!n) return;
  if (n.repeat === 'none') update(id, { remindAt: null, lastDone: Date.now() });
  else update(id, { lastDone: Date.now() });
}

// Plans the notifications for `days` (['YYYY-MM-DD', …]). Pure apart from reading the notes.
// [{ at, title, body, extra: { kind: 'note', id } }]
export function plan(days, now = new Date(), all = list(), p = prefs()) {
  const out = [];
  const end = new Date(days[days.length - 1] + 'T23:59:59');
  const pri = all.filter((n) => n.priority && !isEmpty(n));
  for (const n of pri) {
    let at = nextAt(n, now);
    const step = n.repeat === 'daily' ? 864e5 : n.repeat === 'weekly' ? 6048e5 : 0;
    while (at && at <= end) {
      out.push({ at, title: `⏰ ${titleOf(n)}`, body: preview(n) || 'Your priority note', extra: { kind: 'note', id: n.id } });
      at = step ? new Date(at.getTime() + step) : null;
    }
  }
  // Nudges for priority notes that have no time: one a day, taking turns.
  const quiet = pri.filter((n) => !n.remindAt).sort((a, b) => a.created - b.created);
  if (p.nudge && quiet.length) {
    const [hh, mm] = (p.nudgeAt || '10:00').split(':').map(Number);
    for (const d of days) {
      const at = new Date(`${d}T${pad2(hh)}:${pad2(mm)}`);
      if (at <= now) continue;
      const k = Math.floor(at.getTime() / 864e5) % quiet.length;
      const n = quiet[k];
      out.push({
        at,
        title: `📌 Don't forget: ${titleOf(n)}`,
        body: preview(n) || 'A priority note is waiting for you.',
        extra: { kind: 'note', id: n.id, nudge: true },
      });
    }
  }
  return out;
}

// A few plain lines from the note for a notification or a widget.
export function preview(n, max = 140) {
  const body = n.body
    .split('\n')
    .filter((l) => l.trim() && l.trim() !== '---')
    .filter((l, i) => !(i === 0 && !n.title.trim()))
    .map((l) => l.replace(/^#{1,2}\s/, '').trim())
    .join('\n');
  return body.length > max ? body.slice(0, max - 1) + '…' : body;
}

// For the home-screen widget: up to four notes, priority first.
export function forWidget(now = new Date()) {
  const all = sorted(list().filter((n) => !isEmpty(n)));
  return {
    count: all.length,
    priority: all.filter((n) => n.priority).length,
    items: all.slice(0, 4).map((n) => {
      const at = nextAt(n, now);
      const c = checkCount(n.body);
      return {
        title: titleOf(n),
        line: preview(n, 80).split('\n')[0] || '',
        priority: !!n.priority,
        when: at ? whenLabel(at, now) : n.priority ? 'Daily nudge' : '',
        checks: c.total ? `${c.done}/${c.total}` : '',
      };
    }),
  };
}
