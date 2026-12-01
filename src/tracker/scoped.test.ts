import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, type CardRow, type ReviewRow, type VocabRow } from '../db/db';
import { loadProgress } from './progress/repo';
import { planToday, usageToday } from './review/repo';
import { loadStatuses, saveVocab } from './vocab/repo';
import { packFor } from '../languages/packs';

const TABLES = ['islands', 'pages', 'files', 'vocab', 'cards', 'reviews', 'studyLog', 'settings'] as const;
const wipe = () => Promise.all(TABLES.map((t) => (db as any)[t].clear()));
beforeEach(wipe);

const NOW = new Date(2026, 5, 10, 12, 0, 0).getTime();
const DAY = 86_400_000;

const word = (id: string, islandId: string): VocabRow => ({ id, islandId, lemma: id, type: 'other', meaning: 'm', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1 });
const card = (id: string, vocabId: string, islandId: string, extra: Partial<CardRow> = {}): CardRow =>
  ({ id, islandId, vocabId, key: 'recognition', kind: 'recognition', state: 'new', due: 1, suspended: false, createdAt: 1, ...extra });
const rev = (id: string, cardId: string, vocabId: string, islandId: string, ts: number, extra: Partial<ReviewRow> = {}): ReviewRow =>
  ({ id, islandId, cardId, vocabId, ts, rating: 3, mode: 'scheduled', ms: 1000, prevState: 'review', ...extra });

describe('daily limits count per island', () => {
  async function setup() {
    for (const [isl, n] of [['A', 5], ['B', 5]] as const) {
      for (let i = 0; i < n; i++) { await db.vocab.add(word(`${isl}w${i}`, isl)); await db.cards.add(card(`${isl}c${i}`, `${isl}w${i}`, isl, { createdAt: i })); }
    }
    // Island A already introduced 3 new cards today and did 2 reviews; island B did nothing.
    await db.reviews.bulkAdd([
      rev('a1', 'Ac0', 'Aw0', 'A', NOW - 1000, { prevState: 'new' }), rev('a2', 'Ac1', 'Aw1', 'A', NOW - 2000, { prevState: 'new' }),
      rev('a3', 'Ac2', 'Aw2', 'A', NOW - 3000, { prevState: 'new' }), rev('a4', 'Ac0', 'Aw0', 'A', NOW - 4000, { prevState: 'review' }),
      rev('a5', 'Ac0', 'Aw0', 'A', NOW - 5000, { prevState: 'review' }),
    ]);
    await db.settings.put({ id: 'main', newPerDay: 4, maxReviewsPerDay: 50, desiredRetention: 0.9, lenientUmlaut: true, rolloverHour: 4, autoplayAudio: false, dailyGoal: 20 });
  }
  it('usageToday reads only that island', async () => {
    await setup();
    const a = await usageToday(NOW, 4, 'A');
    const b = await usageToday(NOW, 4, 'B');
    expect([a.newDone, a.reviewsDone]).toEqual([3, 2]);
    expect([b.newDone, b.reviewsDone]).toEqual([0, 0]);
  });
  it('the same limits apply to each island separately', async () => {
    await setup();
    const s = (await db.settings.get('main'))!;
    expect((await planToday(s, 'A', NOW)).counts.new).toBe(1); // 4 - 3 already done
    expect((await planToday(s, 'B', NOW)).counts.new).toBe(4); // untouched
  });
  it('a queue only ever holds cards of its island', async () => {
    await setup();
    const s = (await db.settings.get('main'))!;
    const plan = await planToday(s, 'B', NOW);
    expect(plan.ids.every((id) => id.startsWith('Bc'))).toBe(true);
  });
  it('yesterday does not count (study-day rollover still applies per island)', async () => {
    await setup();
    await db.reviews.add(rev('old', 'Bc0', 'Bw0', 'B', NOW - DAY, { prevState: 'new' }));
    expect((await usageToday(NOW, 4, 'B')).newDone).toBe(0);
  });
});

describe('vocab statuses are per island', () => {
  it('reads only the cards of that island', async () => {
    await db.vocab.bulkAdd([word('x', 'A'), word('y', 'B')]);
    await db.cards.bulkAdd([card('cx', 'x', 'A', { state: 'review' }), card('cy', 'y', 'B', { state: 'learning' })]);
    expect(await loadStatuses([word('x', 'A')], 'A')).toEqual({ x: 'review' });
  });
  it('saving a word gives its cards the word\'s island, and the pack decides which cards exist', async () => {
    const v: VocabRow = { ...word('n', 'A'), type: 'noun', article: 'der', examples: [{ de: 'Ein {{n}}.' }] };
    await saveVocab(v, packFor({ kind: 'language', languageCode: 'de' }));
    expect((await db.cards.where('vocabId').equals('n').toArray()).map((c) => [c.key, c.islandId]).sort()).toEqual([['article', 'A'], ['cloze:0', 'A'], ['production', 'A'], ['recognition', 'A']]);
    const w: VocabRow = { ...word('m', 'B'), type: 'noun', article: 'der', examples: [{ de: 'Un {{m}}.' }] };
    await saveVocab(w, packFor({ kind: 'language', languageCode: 'es' }));
    expect((await db.cards.where('vocabId').equals('m').toArray()).map((c) => c.key).sort()).toEqual(['cloze:0', 'production', 'recognition']);
  });
  it('changing a word\'s island pack removes cards the pack no longer has', async () => {
    const v: VocabRow = { ...word('n', 'A'), type: 'noun', article: 'der' };
    await saveVocab(v, packFor({ kind: 'language', languageCode: 'de' }));
    await saveVocab(v, packFor({ kind: 'topic' }));
    expect((await db.cards.where('vocabId').equals('n').toArray()).map((c) => c.key).sort()).toEqual(['production', 'recognition']);
  });
});

describe('progress: streak is global, the rest follows the island', () => {
  const yesterday = NOW - DAY;
  async function setup() {
    await db.vocab.bulkAdd([word('a', 'A'), word('b', 'B')]);
    await db.cards.bulkAdd([card('ca', 'a', 'A', { state: 'review', reps: 1, lapses: 2, lastReview: NOW - 1000, stability: 2, difficulty: 5, due: NOW + DAY }), card('cb', 'b', 'B', { state: 'review', reps: 1, lapses: 1, lastReview: NOW - 1000, stability: 2, difficulty: 5, due: NOW + DAY })]);
    await db.reviews.bulkAdd([rev('r1', 'ca', 'a', 'A', NOW - 500), rev('r2', 'cb', 'b', 'B', yesterday)]);
    await db.studyLog.bulkAdd([{ id: 'la', islandId: 'A', date: '2026-06-10', minutes: 5 }, { id: 'lb', islandId: 'B', date: '2026-06-08', minutes: 9 }]);
  }
  it('island scope: activity, log and weak words only from that island; streak days from everything', async () => {
    await setup();
    const d = await loadProgress({ islandId: 'A', all: false }, NOW);
    expect([...d.activity.keys()]).toEqual([d.today]);
    expect(d.log.map((l) => l.id)).toEqual(['la']);
    expect(d.weak.map((w) => w.vocab.id)).toEqual(['a']);
    expect(d.streakDays.has('2026-06-09')).toBe(true); // island B's review keeps the global streak alive
    expect(d.streakDays.has('2026-06-08')).toBe(true); // island B's study log counts too
  });
  it('"All islands" shows everything', async () => {
    await setup();
    const d = await loadProgress({ islandId: 'A', all: true }, NOW);
    expect(d.activity.size).toBe(2);
    expect(d.log.map((l) => l.id).sort()).toEqual(['la', 'lb']);
    expect(d.weak.map((w) => w.vocab.id).sort()).toEqual(['a', 'b']);
  });
});
