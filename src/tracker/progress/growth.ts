import { studyDayKey } from '../review/studyDay';
import { addDays } from './stats';
import { lastNWeekStarts, weekStartKey } from './weeks';

export type GrowthRange = '3m' | '12m' | 'all';
export interface GrowthPoint { key: string; total: number }
export type DayCounts = Map<string, number>;

/** Words added per study day, from the creation times (same rollover hour as Review). */
export function wordDayCounts(createdAts: number[], rollover: number): DayCounts {
  const m: DayCounts = new Map();
  for (const t of createdAts) { const k = studyDayKey(t, rollover); m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}

/** Calendar months back or forward from a day key; a day that does not exist in the target month moves to its last day. */
export function addMonths(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const t = y * 12 + (m - 1) + n, ty = Math.floor(t / 12), tm = t % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${String(tm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

/** Cumulative word count per day from the start of the range to today. Words from before the range are the starting level. */
export function growthSeries(days: DayCounts, today: string, range: GrowthRange): { start: string; points: GrowthPoint[] } {
  const keys = [...days.keys()].filter((k) => k <= today).sort();
  const first = keys[0] ?? today;
  const start = range === 'all' ? first : addMonths(today, range === '3m' ? -3 : -12);
  let total = 0;
  for (const k of keys) if (k < start) total += days.get(k)!;
  const points: GrowthPoint[] = [];
  for (let k = start; k <= today; k = addDays(k, 1)) { total += days.get(k) ?? 0; points.push({ key: k, total }); }
  return { start, points };
}

export function growthTiles(days: DayCounts, today: string) {
  const wk = weekStartKey(today), month = today.slice(0, 7);
  let total = 0, week = 0, m = 0;
  for (const [k, n] of days) {
    if (k > today) continue;
    total += n;
    if (k >= wk) week += n;
    if (k.startsWith(month)) m += n;
  }
  return { total, week, month: m };
}

/** Words added in each of the last n weeks. The average covers the completed weeks only, because the current week is still running. */
export function newWordsPerWeek(days: DayCounts, today: string, n = 12) {
  const starts = lastNWeekStarts(today, n);
  const per = new Map(starts.map((s) => [s, 0]));
  for (const [k, c] of days) { const w = weekStartKey(k); if (per.has(w) && k <= today) per.set(w, per.get(w)! + c); }
  const weeks = starts.map((week) => ({ week, count: per.get(week)! }));
  const done = weeks.slice(0, -1);
  return { weeks, average: done.length ? done.reduce((s, w) => s + w.count, 0) / done.length : 0 };
}
