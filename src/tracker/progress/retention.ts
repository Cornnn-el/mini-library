import type { CardState } from '../../db/db';
import { studyDayKey } from '../review/studyDay';
import { addDays } from './stats';
import { lastNWeekStarts, weekStartKey } from './weeks';

/** Fewer scheduled Review-card answers than this in a week and the week is drawn as a gap. */
export const MIN_ANSWERS = 20;
export interface RetentionRow { ts: number; mode: 'scheduled' | 'free'; prevState?: CardState; rating: 1 | 2 | 3 | 4 }
export interface RetentionWeek { week: string; n: number; kept: number; rate: number | null }

/** True retention counts only scheduled answers on a card that was in the Review state when it was answered; Hard, Good and Easy mean remembered. */
const counts = (r: RetentionRow) => r.mode === 'scheduled' && r.prevState === 'review';

export function retentionWeeks(rows: RetentionRow[], today: string, rollover: number, weeks = 12): RetentionWeek[] {
  const starts = lastNWeekStarts(today, weeks);
  const acc = new Map(starts.map((w) => [w, { n: 0, kept: 0 }]));
  for (const r of rows) {
    if (!counts(r)) continue;
    const a = acc.get(weekStartKey(studyDayKey(r.ts, rollover)));
    if (a) { a.n++; if (r.rating >= 2) a.kept++; }
  }
  return starts.map((week) => { const { n, kept } = acc.get(week)!; return { week, n, kept, rate: n >= MIN_ANSWERS ? kept / n : null }; });
}

/** The last 30 study days, no minimum: a tile shows whatever there is. */
export function retentionRecent(rows: RetentionRow[], today: string, rollover: number, days = 30) {
  const from = addDays(today, 1 - days);
  let n = 0, kept = 0;
  for (const r of rows) {
    if (!counts(r)) continue;
    const k = studyDayKey(r.ts, rollover);
    if (k < from || k > today) continue;
    n++; if (r.rating >= 2) kept++;
  }
  return { n, kept, rate: n ? kept / n : null };
}
