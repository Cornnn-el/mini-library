import { db, type SettingsRow, type StudyLogRow, type VocabRow } from '../../db/db';
import { loadSettings } from '../review/repo';
import { makeScheduler, toFsrsCard } from '../review/scheduler';
import { studyDayKey } from '../review/studyDay';
import { addToActivity, rankWeak, type Activity, type WeakInput } from './stats';

export interface WeakWord { vocab: VocabRow; lapses: number; retrievability: number }
export interface ProgressData { settings: SettingsRow; today: string; activity: Activity; log: StudyLogRow[]; weak: WeakWord[] }

/** Stream every review once and count it per study day. Only the small per-day totals stay in memory. */
async function loadActivity(rollover: number): Promise<Activity> {
  const a: Activity = new Map();
  await db.reviews.each((r) => addToActivity(a, r, rollover));
  return a;
}

/** Per word: lapses summed over its cards and the average chance of recalling it right now (FSRS). */
async function loadWeak(s: SettingsRow, now: number): Promise<WeakWord[]> {
  const sched = makeScheduler(s.desiredRetention, false);
  const when = new Date(now);
  const per = new Map<string, { lapses: number; r: number[] }>();
  await db.cards.each((c) => {
    if (c.suspended || c.state === 'new' || !c.reps) return;
    const e = per.get(c.vocabId) ?? { lapses: 0, r: [] };
    e.lapses += c.lapses ?? 0;
    e.r.push(sched.get_retrievability(toFsrsCard(c, when), when, false));
    per.set(c.vocabId, e);
  });
  const inputs: WeakInput[] = [...per].map(([vocabId, e]) => ({ vocabId, lapses: e.lapses, retrievability: e.r.reduce((x, y) => x + y, 0) / e.r.length }));
  const top = rankWeak(inputs);
  const words = await db.vocab.bulkGet(top.map((t) => t.vocabId));
  return top.flatMap((t, i) => (words[i] && !words[i]!.suspended ? [{ vocab: words[i]!, lapses: t.lapses, retrievability: t.retrievability }] : []));
}

export async function loadProgress(now = Date.now()): Promise<ProgressData> {
  const settings = await loadSettings();
  const [activity, log, weak] = await Promise.all([
    loadActivity(settings.rolloverHour), db.studyLog.orderBy('date').reverse().toArray(), loadWeak(settings, now),
  ]);
  return { settings, today: studyDayKey(now, settings.rolloverHour), activity, log, weak };
}

export const addLog = (row: StudyLogRow) => db.studyLog.add(row);
export const deleteLog = (id: string) => db.studyLog.delete(id);
