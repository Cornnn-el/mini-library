import { db, type SettingsRow, type StudyLogRow, type VocabRow } from '../../db/db';
import { loadSettings } from '../review/repo';
import { makeScheduler, toFsrsCard } from '../review/scheduler';
import { studyDayKey } from '../review/studyDay';
import { packFor } from '../../languages/packs';
import type { CardLite, WordGroup, WordLite } from './distribution';
import type { InsightInput } from './insights';
import type { RetentionRow } from './retention';
import { addDays, addToActivity, rankWeak, type Activity, type WeakInput } from './stats';
import { lastNWeekStarts } from './weeks';

export interface WeakWord { vocab: VocabRow; lapses: number; retrievability: number }
/** `streakDays` always covers every island: studying anything keeps the streak. The rest follows `scope`. */
export interface ProgressData { settings: SettingsRow; today: string; activity: Activity; log: StudyLogRow[]; weak: WeakWord[]; streakDays: Set<string>; insight: InsightInput }
export interface ProgressScope { islandId: string; all: boolean }

/** Stream every review once. Per-day totals stay in memory: one set for the streak, one for the chosen scope. Retention keeps only the few fields it needs, and only for the weeks it draws. */
async function loadActivity(rollover: number, scope: ProgressScope, today: string) {
  const activity: Activity = new Map();
  const days = new Set<string>();
  const retention: RetentionRow[] = [];
  const [y, m, d] = addDays(lastNWeekStarts(today, 12)[0], -1).split('-').map(Number);
  const since = new Date(y, m - 1, d).getTime();
  let reviewMs = 0;
  await db.reviews.each((r) => {
    days.add(studyDayKey(r.ts, rollover));
    if (!scope.all && r.islandId !== scope.islandId) return;
    addToActivity(activity, r, rollover);
    reviewMs += r.ms;
    if (r.mode === 'scheduled' && r.prevState === 'review' && r.ts >= since) retention.push({ ts: r.ts, mode: r.mode, prevState: r.prevState, rating: r.rating });
  });
  return { activity, days, retention, reviewMs };
}

/** Words reduced to what the distribution and growth charts read, with the kind of study space they belong to. */
async function loadWords(scope: ProgressScope): Promise<WordLite[]> {
  const group = new Map<string, WordGroup>();
  for (const i of await db.islands.toArray()) { const p = packFor(i); group.set(i.id, p.id === 'topic' ? 'topic' : p.fields.article ? 'article' : 'plain'); }
  const out: WordLite[] = [];
  const each = scope.all ? db.vocab.toCollection() : db.vocab.where('islandId').equals(scope.islandId);
  await each.each((v) => out.push({ id: v.id, islandId: v.islandId, createdAt: v.createdAt, type: v.type, level: v.level, article: v.article, tags: v.tags, suspended: v.suspended, group: group.get(v.islandId) ?? 'plain' }));
  return out;
}

/** Per word: lapses summed over its cards and the average chance of recalling it right now (FSRS). */
async function loadWeak(s: SettingsRow, now: number, scope: ProgressScope): Promise<{ weak: WeakWord[]; cards: CardLite[] }> {
  const sched = makeScheduler(s.desiredRetention, false);
  const when = new Date(now);
  const per = new Map<string, { lapses: number; r: number[] }>();
  const each = scope.all ? db.cards.toCollection() : db.cards.where('islandId').equals(scope.islandId);
  const cards: CardLite[] = [];
  await each.each((c) => {
    cards.push({ vocabId: c.vocabId, islandId: c.islandId, state: c.state, due: c.due, suspended: c.suspended, stability: c.stability });
    if (c.suspended || c.state === 'new' || !c.reps) return;
    const e = per.get(c.vocabId) ?? { lapses: 0, r: [] };
    e.lapses += c.lapses ?? 0;
    e.r.push(sched.get_retrievability(toFsrsCard(c, when), when, false));
    per.set(c.vocabId, e);
  });
  const inputs: WeakInput[] = [...per].map(([vocabId, e]) => ({ vocabId, lapses: e.lapses, retrievability: e.r.reduce((x, y) => x + y, 0) / e.r.length }));
  const top = rankWeak(inputs);
  const words = await db.vocab.bulkGet(top.map((t) => t.vocabId));
  const weak = top.flatMap((t, i) => (words[i] && !words[i]!.suspended ? [{ vocab: words[i]!, lapses: t.lapses, retrievability: t.retrievability }] : []));
  return { weak, cards };
}

export async function loadProgress(scope: ProgressScope, now = Date.now()): Promise<ProgressData> {
  const settings = await loadSettings();
  const today = studyDayKey(now, settings.rolloverHour);
  const logs = await db.studyLog.toArray();
  const [{ activity, days, retention, reviewMs }, { weak, cards }, words] = await Promise.all([loadActivity(settings.rolloverHour, scope, today), loadWeak(settings, now, scope), loadWords(scope)]);
  const streakDays = new Set(days);
  logs.forEach((l) => streakDays.add(l.date));
  const log = logs.filter((l) => scope.all || l.islandId === scope.islandId).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const insight: InsightInput = { today, rolloverHour: settings.rolloverHour, words, cards, retentionRows: retention, reviewMs, log };
  return { settings, today, activity, log, weak, streakDays, insight };
}

export const addLog = (row: StudyLogRow) => db.studyLog.add(row);
export const deleteLog = (id: string) => db.studyLog.delete(id);
