import type { StudyLogRow } from '../../db/db';
import { distributions, wordStatuses, type CardLite, type WordLite } from './distribution';
import { growthSeries, growthTiles, newWordsPerWeek, wordDayCounts, type GrowthRange } from './growth';
import { retentionRecent, retentionWeeks, type RetentionRow } from './retention';
import { studyTime } from './studyTime';
import { upcoming } from './upcoming';

/** Everything the new charts read, already reduced by the loader to the active scope. */
export interface InsightInput {
  today: string; rolloverHour: number;
  words: WordLite[]; cards: CardLite[];
  /** Scheduled answers from the last 12 weeks plus 30 days, with only the fields retention needs. */
  retentionRows: RetentionRow[];
  /** Total review time over all answers (ms). */
  reviewMs: number;
  log: Pick<StudyLogRow, 'minutes' | 'category'>[];
}

export function computeInsights(i: InsightInput, range: GrowthRange) {
  const days = wordDayCounts(i.words.map((w) => w.createdAt), i.rolloverHour);
  return {
    tiles: growthTiles(days, i.today),
    growth: growthSeries(days, i.today, range),
    weekly: newWordsPerWeek(days, i.today),
    retention: retentionWeeks(i.retentionRows, i.today, i.rolloverHour),
    retention30: retentionRecent(i.retentionRows, i.today, i.rolloverHour),
    dist: distributions(i.words, wordStatuses(i.words, i.cards)),
    upcoming: upcoming(i.cards, i.today, i.rolloverHour),
    time: studyTime(i.reviewMs, i.log),
  };
}
export type Insights = ReturnType<typeof computeInsights>;

/** Memoized per loaded data (one object per scope load) and growth range, so switching tabs or ranges never recomputes what is already known. */
const cache = new WeakMap<InsightInput, Map<GrowthRange, Insights>>();
export function insightsFor(i: InsightInput, range: GrowthRange): Insights {
  let m = cache.get(i);
  if (!m) { m = new Map(); cache.set(i, m); }
  let r = m.get(range);
  if (!r) { r = computeInsights(i, range); m.set(range, r); }
  return r;
}
