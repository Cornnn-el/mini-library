import { REVIEW } from '../../config';
import { db, type CardRow, type ReviewRow, type SettingsRow, type VocabRow } from '../../db/db';
import { buildQueue, type QueuePlan } from './queue';
import { normalizeSettings } from './settings';
import { studyDayEnd, studyDayStart } from './studyDay';

export async function loadSettings(): Promise<SettingsRow> {
  return normalizeSettings(await db.settings.get('main'));
}

export async function saveSettings(s: SettingsRow): Promise<SettingsRow> {
  // lastBackupAt (backup) and activeIslandId (islands) belong to other features: never overwrite them from this dialog.
  const cur = await db.settings.get('main');
  const clean = normalizeSettings({ ...s, lastBackupAt: cur?.lastBackupAt, activeIslandId: cur?.activeIslandId });
  await db.settings.put(clean);
  return clean;
}

/** What was already done in the current study day (scheduled mode only). */
export async function usageToday(now: number, rollover: number, islandId: string) {
  const from = studyDayStart(now, rollover), to = studyDayEnd(now, rollover);
  // Daily limits are per island: only this island's answers count against them.
  const rows = await db.reviews.where('[islandId+ts]').between([islandId, from], [islandId, to], true, false).toArray();
  const scheduled = rows.filter((r) => r.mode === 'scheduled');
  const introduced = new Set(scheduled.filter((r) => r.prevState === 'new').map((r) => r.vocabId));
  const newDone = new Set(scheduled.filter((r) => r.prevState === 'new').map((r) => r.cardId)).size;
  const reviewsDone = scheduled.filter((r) => r.prevState === 'review').length;
  return { introduced, newDone, reviewsDone, total: rows.length };
}

/** Cards that could be studied now. Reads the table once; nothing is kept in React state. */
async function candidateCards(dayEnd: number, now: number, islandId: string): Promise<CardRow[]> {
  const learnAhead = now + REVIEW.learnAheadMin * 60_000;
  return db.cards.where('islandId').equals(islandId).filter((c) => !c.suspended && (c.state === 'new' || c.due < Math.max(dayEnd, learnAhead))).toArray();
}

export async function planToday(s: SettingsRow, islandId: string, now = Date.now()): Promise<QueuePlan> {
  const dayEnd = studyDayEnd(now, s.rolloverHour);
  const used = await usageToday(now, s.rolloverHour, islandId);
  return buildQueue(await candidateCards(dayEnd, now, islandId), {
    now, dayEnd, learnAheadMs: REVIEW.learnAheadMin * 60_000, introducedVocab: used.introduced,
    newLeft: Math.max(0, s.newPerDay - used.newDone), reviewsLeft: Math.max(0, s.maxReviewsPerDay - used.reviewsDone),
  });
}

export async function loadCards(ids: string[]): Promise<Map<string, CardRow>> {
  const rows = await db.cards.bulkGet(ids);
  return new Map(rows.filter((c): c is CardRow => !!c).map((c) => [c.id, c]));
}

export async function loadVocab(ids: string[]): Promise<Map<string, VocabRow>> {
  const rows = await db.vocab.bulkGet([...new Set(ids)]);
  return new Map(rows.filter((v): v is VocabRow => !!v).map((v) => [v.id, v]));
}

/** Save a scheduled answer: the new card state and the review row, in one transaction. */
export async function recordScheduled(next: CardRow, review: ReviewRow) {
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.cards.put(next);
    await db.reviews.add(review);
  });
}

/** Free practice leaves the schedule alone and only writes the review row. */
export const recordFree = (review: ReviewRow) => db.reviews.add(review);

/** Undo: put the card back as it was and delete the review row. */
export async function undoAnswer(before: CardRow | null, reviewId: string) {
  await db.transaction('rw', db.cards, db.reviews, async () => {
    if (before) await db.cards.put(before);
    await db.reviews.delete(reviewId);
  });
}

/** Cards for free practice: all unsuspended cards of the given words, filtered by kind. */
export async function freeCards(vocabIds: string[], kinds: string[]): Promise<CardRow[]> {
  const rows = await db.cards.where('vocabId').anyOf(vocabIds).toArray();
  return rows.filter((c) => !c.suspended && kinds.includes(c.kind));
}
