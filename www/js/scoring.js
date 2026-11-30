import { addDays } from './dates.js';

// The point rules. Change the numbers here and the whole app follows.
export const RULES = {
  perTask: 10,           // each task finished on its day
  dailyCap: 15,          // at most this many finished tasks count per day
  fullListRatio: 0.8,    // finish this share of the day's list...
  fullListMultiplier: 1.5, // ...and the day's task points are multiplied by this
  streakMinDone: 3,      // a day keeps your streak alive with this many tasks done
  streakStep: 2,         // streak bonus: this many points per day in the streak...
  streakCap: 30,         // ...up to this much per day
  missedPenalty: 5,      // each task that slipped into Past
};

// rows: [{ d: 'YYYY-MM-DD', total, done }] for ONE user, any order.
// Returns one entry per day up to and including today, oldest first.
export function scoreDays(rows, today) {
  const days = rows.filter((r) => r.d <= today).sort((a, b) => (a.d < b.d ? -1 : 1));
  const out = [];
  let streak = 0;
  let lastQualifying = null;

  for (const r of days) {
    const qualifies = r.done >= RULES.streakMinDone;
    if (qualifies) {
      streak = lastQualifying && addDays(lastQualifying, 1) === r.d ? streak + 1 : 1;
      lastQualifying = r.d;
    }

    const counted = Math.min(r.done, RULES.dailyCap);
    let base = counted * RULES.perTask;
    if (r.total > 0 && r.done / r.total >= RULES.fullListRatio) {
      base = Math.round(base * RULES.fullListMultiplier);
    }
    const bonus = qualifies ? Math.min(streak * RULES.streakStep, RULES.streakCap) : 0;
    // Today's unfinished tasks aren't missed yet.
    const missed = r.d < today ? r.total - r.done : 0;
    const penalty = missed * RULES.missedPenalty;

    out.push({
      d: r.d,
      total: r.total,
      done: r.done,
      base,
      bonus,
      penalty,
      points: base + bonus - penalty,
      streak: qualifies ? streak : 0,
    });
  }
  return out;
}

// Totals for a period [since, today], plus the current streak.
export function summarize(rows, today, since) {
  const days = scoreDays(rows, today);
  const inRange = days.filter((x) => !since || x.d >= since);
  const sum = (key) => inRange.reduce((acc, x) => acc + x[key], 0);

  const lastStreakDay = [...days].reverse().find((x) => x.streak > 0);
  const streak =
    lastStreakDay && (lastStreakDay.d === today || lastStreakDay.d === addDays(today, -1))
      ? lastStreakDay.streak
      : 0;

  const todayEntry = days.find((x) => x.d === today);

  return {
    points: sum('points'),
    done: sum('done'),
    total: sum('total'),
    streak,
    todayPoints: todayEntry ? todayEntry.points : 0,
    days,
  };
}

// Turn a list of tasks into per-day counts (what the database's day_counts() returns).
export function countsFromTasks(tasks) {
  const map = new Map();
  for (const t of tasks) {
    const row = map.get(t.due_date) || { d: t.due_date, total: 0, done: 0 };
    row.total += 1;
    if (t.done) row.done += 1;
    map.set(t.due_date, row);
  }
  return [...map.values()];
}
