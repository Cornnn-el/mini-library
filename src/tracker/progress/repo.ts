import { db, type SettingsRow, type StudyLogRow, type VocabRow } from '../../db/db';
import { loadSettings } from '../review/repo';
import { makeScheduler, toFsrsCard } from '../review/scheduler';
import { studyDayKey } from '../review/studyDay';
import { addToActivity, rankWeak, type Activity, type WeakInput } from './stats';

export interface WeakWord { vocab: VocabRow; lapses: number; retrievability: number }
/** `streakDays` always covers every island: studying anything keeps the streak. The rest follows `scope`. */
export interface ProgressData { settings: SettingsRow; today: string; activity: Activity; log: StudyLogRow[]; weak: WeakWord[]; streakDays: Set<string> }
export interface ProgressScope { islandId: string; all: boolean }

/** Stream every review once. Per-day totals stay in memory: one set for the streak, one for the chosen scope. */
async function loadActivity(rollover: number, scope: ProgressScope) {
  const activity: Activity = new Map();
  const days = new Set<string>();
  await db.reviews.each((r) => {
    days.add(studyDayKey(r.ts, rollover));
    if (scope.all || r.islandId === scope.islandId) addToActivity(activity, r, rollover);
  });
  return { activity, days };
}

/** Per word: lapses summed over its cards and the average chance of recalling it right now (FSRS). */
async function loadWeak(s: SettingsRow, now: number, scope: ProgressScope): Promise<WeakWord[]> {
  const sched = makeScheduler(s.desiredRetention, false);
  const when = new Date(now);
  const per = new Map<string, { lapses: number; r: number[] }>();
  const each = scope.all ? db.cards.toCollection() : db.cards.where('islandId').equals(scope.islandId);
  await each.each((c) => {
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

export async function loadProgress(scope: ProgressScope, now = Date.now()): Promise<ProgressData> {
  const settings = await loadSettings();
  const logs = await db.studyLog.toArray();
  const [{ activity, days }, weak] = await Promise.all([loadActivity(settings.rolloverHour, scope), loadWeak(settings, now, scope)]);
  const streakDays = new Set(days);
  logs.forEach((l) => streakDays.add(l.date));
  const log = logs.filter((l) => scope.all || l.islandId === scope.islandId).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { settings, today: studyDayKey(now, settings.rolloverHour), activity, log, weak, streakDays };
}

export const addLog = (row: StudyLogRow) => db.studyLog.add(row);
export const deleteLog = (id: string) => db.studyLog.delete(id);
