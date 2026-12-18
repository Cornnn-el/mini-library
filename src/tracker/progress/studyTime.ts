import type { StudyLogRow } from '../../db/db';
import { LOG_CATEGORIES } from './studyLog';

/** Review time from the stored answer durations plus the minutes logged by hand, and the logged minutes per category (no category counts as "other"). */
export function studyTime(reviewMs: number, log: Pick<StudyLogRow, 'minutes' | 'category'>[]) {
  const per = new Map<string, number>();
  let loggedMin = 0;
  for (const r of log) {
    if (!r.minutes) continue;
    loggedMin += r.minutes;
    const id = r.category ?? 'other';
    per.set(id, (per.get(id) ?? 0) + r.minutes);
  }
  const reviewMin = Math.round(reviewMs / 60_000), totalMin = reviewMin + loggedMin;
  return {
    reviewMin, loggedMin, totalMin, hours: Math.round(totalMin / 6) / 10,
    byCategory: LOG_CATEGORIES.filter((c) => per.has(c.id)).map((c) => ({ id: c.id, label: c.label, minutes: per.get(c.id)! })),
  };
}
