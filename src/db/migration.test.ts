import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ISLAND_ID } from '../islands/model';

const bytes = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 5 + seed) & 255);
const arr = async (b: Blob) => Array.from(new Uint8Array(await b.arrayBuffer()));

/** The REAL old schema (versions 1 to 3, exactly as shipped before Phase 7A). */
function openOld() {
  const old = new Dexie('mini-library');
  old.version(1).stores({ pages: 'id, createdAt, updatedAt', files: 'id' });
  old.version(2).stores({ tracks: 'id, addedAt', player: 'id' });
  old.version(3).stores({
    vocab: 'id, lemma, type, level, article, createdAt, updatedAt, *tags',
    cards: 'id, vocabId, key, kind, due',
    reviews: 'id, cardId, vocabId, ts',
    studyLog: 'id, date',
    settings: 'id',
  });
  return old;
}

const pages = [
  { id: 'p-late', title: 'Late', content: [{ type: 'paragraph', content: 'b' }, { type: 'image', props: { url: 'dexie:f1' } }], createdAt: 3000, updatedAt: 9000 },
  { id: 'p-early', title: 'Early', content: [], createdAt: 1000, updatedAt: 1500 },
  { id: 'p-mid', title: 'Mid', content: [{ type: 'paragraph', content: 'm' }], createdAt: 2000, updatedAt: 2500 },
];
const vocab = [
  { id: 'v1', lemma: 'Tisch', type: 'noun', article: 'der', plural: 'Tische', meaning: 'table', notes: '', tags: ['a1', 'home'], examples: [{ de: 'Der {{Tisch}} ist groß.', tr: 'The table is big.' }], suspended: false, createdAt: 10, updatedAt: 20, register: 'neutral', audioFileId: 'f1' },
  { id: 'v2', lemma: 'gehen', type: 'verb', meaning: 'to go', notes: 'n', tags: [], examples: [], suspended: true, createdAt: 11, updatedAt: 21, verb: { auxiliary: 'sein', separable: false, irregular: true, partizip2: 'gegangen' } },
];
const cards = [
  { id: 'c1', vocabId: 'v1', key: 'recognition', kind: 'recognition', state: 'review', due: 5000, suspended: false, createdAt: 10, stability: 3, difficulty: 5, reps: 2, lapses: 0, lastReview: 4000 },
  { id: 'c2', vocabId: 'v2', key: 'recognition', kind: 'recognition', state: 'new', due: 11, suspended: true, createdAt: 11 },
];
const reviews = [
  { id: 'r1', cardId: 'c1', vocabId: 'v1', ts: 4000, rating: 3, mode: 'scheduled', ms: 900, prevState: 'learning', correct: true },
  { id: 'r2', cardId: 'c1', vocabId: 'v1', ts: 4100, rating: 1, mode: 'free', ms: 700 },
];
const studyLog = [{ id: 's1', date: '2026-03-01', minutes: 20, category: 'grammar', note: 'Artikel', resource: 'Book' }];
const settings = { id: 'main', newPerDay: 7, maxReviewsPerDay: 90, desiredRetention: 0.9, lenientUmlaut: true, rolloverHour: 4, autoplayAudio: false, dailyGoal: 20, lastBackupAt: 123456 };

describe('Dexie v3 -> v4 upgrade (real old database)', () => {
  it('creates the German island and keeps every row, blob and setting', async () => {
    const old = openOld();
    await old.open();
    await old.table('pages').bulkAdd(pages);
    await old.table('files').add({ id: 'f1', name: 'pic.png', type: 'image/png', blob: new Blob([bytes(400, 1)], { type: 'image/png' }) });
    await old.table('tracks').add({ id: 't1', title: 'Song', artist: 'Band', audio: new Blob([bytes(5000, 2)], { type: 'audio/mpeg' }), cover: new Blob([bytes(300, 3)], { type: 'image/png' }), palette: ['#111', '#222'], addedAt: 77 });
    await old.table('player').add({ id: 'state', currentId: 't1', volume: 0.5, position: 4.2 });
    await old.table('vocab').bulkAdd(vocab);
    await old.table('cards').bulkAdd(cards);
    await old.table('reviews').bulkAdd(reviews);
    await old.table('studyLog').bulkAdd(studyLog);
    await old.table('settings').add(settings);
    old.close();

    const { db } = await import('./db');
    await db.open();
    expect(db.verno).toBe(4);

    const islands = await db.islands.toArray();
    expect(islands).toHaveLength(1);
    expect(islands[0]).toMatchObject({ id: DEFAULT_ISLAND_ID, name: 'German', kind: 'language', languageCode: 'de', themeId: 'german', buildingName: 'Bibliothek', archived: false, order: 0 });
    expect(typeof islands[0].seed).toBe('number');

    const got = await db.pages.orderBy('createdAt').toArray();
    expect(got.map((p) => p.id)).toEqual(['p-early', 'p-mid', 'p-late']);
    expect(got.map((p) => p.order)).toEqual([0, 1, 2]);
    expect(got.every((p) => p.parentId === null && p.islandId === DEFAULT_ISLAND_ID)).toBe(true);
    for (const p of pages) {
      const row = got.find((g) => g.id === p.id)!;
      expect({ id: row.id, title: row.title, content: row.content, createdAt: row.createdAt, updatedAt: row.updatedAt }).toEqual(p);
    }

    const strip = (rows: any[]) => rows.map(({ islandId, ...r }) => r).sort((a, b) => a.id.localeCompare(b.id));
    for (const [name, original] of [['vocab', vocab], ['cards', cards], ['reviews', reviews], ['studyLog', studyLog]] as const) {
      const rows = await (db as any)[name].toArray();
      expect(rows.every((r: any) => r.islandId === DEFAULT_ISLAND_ID), name).toBe(true);
      expect(strip(rows), name).toEqual(strip([...original]));
    }

    // global tables untouched, blob bytes identical
    const f = await db.files.get('f1');
    expect(await arr(f!.blob)).toEqual(Array.from(bytes(400, 1)));
    const t = await db.tracks.get('t1');
    expect(await arr(t!.audio)).toEqual(Array.from(bytes(5000, 2)));
    expect(await arr(t!.cover)).toEqual(Array.from(bytes(300, 3)));
    expect(await db.player.get('state')).toEqual({ id: 'state', currentId: 't1', volume: 0.5, position: 4.2 });
    expect(await db.settings.get('main')).toEqual(settings);

    // the new indexes work
    expect(await db.vocab.where('islandId').equals(DEFAULT_ISLAND_ID).count()).toBe(2);
    expect(await db.reviews.where('[islandId+ts]').between([DEFAULT_ISLAND_ID, 4000], [DEFAULT_ISLAND_ID, 4050], true, false).count()).toBe(1);
  });
});
