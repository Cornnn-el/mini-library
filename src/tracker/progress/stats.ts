import { studyDayKey } from '../review/studyDay';

/** Day keys are 'YYYY-MM-DD' study days. Date math runs in UTC so daylight saving can't shift a day. */
const toUtc = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);

export const addDays = (key: string, n: number) => fromUtc(toUtc(key) + n * 86_400_000);

/** The last n days ending at `todayKey`, oldest first. */
export const lastNDays = (todayKey: string, n: number) => Array.from({ length: n }, (_, i) => addDays(todayKey, i - n + 1));

/** Monday = 0 ... Sunday = 6. */
export const weekdayMon0 = (key: string) => (new Date(toUtc(key)).getUTCDay() + 6) % 7;

export interface DayStat { reviews: number; ms: number; passed: number }
export type Activity = Map<string, DayStat>;

/** Count one review into its study day. The rollover hour is the same one the Review tab uses. */
export function addToActivity(a: Activity, r: { ts: number; ms: number; rating: number }, rollover: number) {
  const key = studyDayKey(r.ts, rollover);
  const d = a.get(key) ?? { reviews: 0, ms: 0, passed: 0 };
  d.reviews++; d.ms += r.ms; if (r.rating >= 3) d.passed++;
  a.set(key, d);
}

/** Current streak counts back from today; a day with no activity yet does not break it until it is over. */
export function computeStreak(active: Set<string>, todayKey: string) {
  let current = 0;
  let k = active.has(todayKey) ? todayKey : addDays(todayKey, -1);
  while (active.has(k)) { current++; k = addDays(k, -1); }
  let longest = 0, run = 0, prev = '';
  for (const day of [...active].sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = day;
  }
  return { current, longest };
}

/** Heatmap shade 0..4, relative to the busiest day. */
export function heatLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((4 * value) / max))) as 1 | 2 | 3 | 4;
}

/** Minutes for a day: review time (at least 1 if there was any) plus logged minutes. */
export function dayMinutes(reviewMs: number, loggedMin: number) {
  return (reviewMs > 0 ? Math.max(1, Math.round(reviewMs / 60_000)) : 0) + loggedMin;
}

export interface WeakInput { vocabId: string; lapses: number; retrievability: number }

/** Weakest words: most lapses first, then lowest recall. Solid words (no lapses, good recall) are left out. */
export function rankWeak(items: WeakInput[], o: { limit?: number; recallBelow?: number } = {}): WeakInput[] {
  const limit = o.limit ?? 10, below = o.recallBelow ?? 0.8;
  return items
    .filter((w) => w.lapses > 0 || w.retrievability < below)
    .sort((a, b) => b.lapses - a.lapses || a.retrievability - b.retrievability)
    .slice(0, limit);
}
