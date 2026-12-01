import 'fake-indexeddb/auto';
import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { DEFAULT_ISLAND_ID, defaultGermanIsland } from '../islands/model';
import { TABLE_NAMES } from './format';
import { parseBackup, previewImport, runImport } from './importer';

const wipe = () => Promise.all(TABLE_NAMES.map((t) => (db as any)[t].clear()));
beforeEach(wipe);

/** A backup exactly as format 1 (Phase 6A) wrote it: no islands, no islandId, pages without parent/order. */
function v1Backup(): Blob {
  const j = (x: unknown) => strToU8(JSON.stringify(x));
  const manifest = { app: 'mini-library', formatVersion: 1, dexieVersion: 3, exportedAt: '2026-03-10T10:00:00.000Z', includesMusic: false, counts: { pages: 2, files: 1, tracks: 0, player: 0, vocab: 2, cards: 1, reviews: 1, studyLog: 1, settings: 1 } };
  return new Blob([zipSync({
    'manifest.json': j(manifest),
    'data/pages.json': j([{ id: 'p-b', title: 'B', content: [{ type: 'image', props: { url: 'dexie:f1' } }], createdAt: 2000, updatedAt: 2100 }, { id: 'p-a', title: 'A', content: [], createdAt: 1000, updatedAt: 1100 }]),
    'data/files.json': j([{ id: 'f1', name: 'a.png', type: 'image/png', size: 3 }]),
    'files/f1': new Uint8Array([9, 8, 7]),
    'data/vocab.json': j([{ id: 'v1', lemma: 'Haus', type: 'noun', article: 'das', meaning: 'house', notes: '', tags: [], examples: [], suspended: false, createdAt: 10, updatedAt: 20 }, { id: 'v2', lemma: 'gehen', type: 'verb', meaning: 'go', notes: '', tags: [], examples: [], suspended: false, createdAt: 11, updatedAt: 21 }]),
    'data/cards.json': j([{ id: 'c1', vocabId: 'v1', key: 'recognition', kind: 'recognition', state: 'new', due: 1, suspended: false, createdAt: 10 }]),
    'data/reviews.json': j([{ id: 'r1', cardId: 'c1', vocabId: 'v1', ts: 5, rating: 3, mode: 'scheduled', ms: 100 }]),
    'data/studyLog.json': j([{ id: 's1', date: '2026-03-01', minutes: 10 }]),
    'data/settings.json': j([{ id: 'main', newPerDay: 6, maxReviewsPerDay: 80, desiredRetention: 0.9, lenientUmlaut: true, rolloverHour: 4, autoplayAudio: false, dailyGoal: 20 }]),
  })]);
}

describe('importing a format-1 backup (made before islands)', () => {
  it('REPLACE: everything lands on the default German island; pages become top-level, ordered by creation', async () => {
    const p = await parseBackup(v1Backup());
    expect(p.manifest.formatVersion).toBe(2);
    await runImport(p, 'replace');
    const islands = await db.islands.toArray();
    expect(islands.map((i) => [i.id, i.name, i.languageCode])).toEqual([[DEFAULT_ISLAND_ID, 'German', 'de']]);
    for (const t of ['vocab', 'cards', 'reviews', 'studyLog'] as const) expect((await (db as any)[t].toArray()).every((r: any) => r.islandId === DEFAULT_ISLAND_ID), t).toBe(true);
    const pages = (await db.pages.toArray()).sort((a, b) => a.order - b.order);
    expect(pages.map((x) => [x.id, x.parentId, x.order, x.islandId])).toEqual([['p-a', null, 0, DEFAULT_ISLAND_ID], ['p-b', null, 1, DEFAULT_ISLAND_ID]]);
    expect(Array.from(new Uint8Array(await (await db.files.get('f1'))!.blob.arrayBuffer()))).toEqual([9, 8, 7]);
  });

  it('MERGE into an empty database creates the German island', async () => {
    await runImport(await parseBackup(v1Backup()), 'merge');
    expect(await db.islands.count()).toBe(1);
    expect(await db.vocab.where('islandId').equals(DEFAULT_ISLAND_ID).count()).toBe(2);
  });

  it('MERGE into a database that already migrated: no second German island, local rename kept, other islands untouched', async () => {
    await db.islands.bulkAdd([
      { ...defaultGermanIsland(500), name: 'Deutsch', buildingName: 'Bücherei', updatedAt: 777 },
      { ...defaultGermanIsland(600), id: 'isl-ja', name: 'Japanese', languageCode: 'ja', themeId: 'japan', order: 1 },
    ]);
    await db.vocab.add({ id: 'jp1', islandId: 'isl-ja', lemma: 'たべる', type: 'verb', meaning: 'eat', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1 });
    await db.vocab.add({ id: 'v1', islandId: DEFAULT_ISLAND_ID, lemma: 'Haus', type: 'noun', meaning: 'LOCAL newer', notes: '', tags: [], examples: [], suspended: false, createdAt: 10, updatedAt: 9999 });
    const parsed = await parseBackup(v1Backup());
    const prev = await previewImport(parsed, 'merge');
    expect(prev.tables.islands).toMatchObject({ incoming: 1, add: 0, update: 0, skip: 1 });
    await runImport(parsed, 'merge');
    const islands = await db.islands.orderBy('order').toArray();
    expect(islands.map((i) => i.name)).toEqual(['Deutsch', 'Japanese']);
    expect(islands.filter((i) => i.languageCode === 'de')).toHaveLength(1);
    expect((await db.vocab.get('v1'))!.meaning).toBe('LOCAL newer');
    expect((await db.vocab.get('v2'))!.islandId).toBe(DEFAULT_ISLAND_ID);
    expect((await db.vocab.get('jp1'))!.islandId).toBe('isl-ja');
  });

  it('MERGE after the German island was deleted here brings it back with the data', async () => {
    await db.islands.add({ ...defaultGermanIsland(600), id: 'isl-ja', name: 'Japanese', languageCode: 'ja', order: 1 });
    await runImport(await parseBackup(v1Backup()), 'merge');
    expect((await db.islands.get(DEFAULT_ISLAND_ID))!.name).toBe('German');
    expect(await db.vocab.where('islandId').equals(DEFAULT_ISLAND_ID).count()).toBe(2);
  });
});

describe('rows that point at an island the backup does not contain', () => {
  it('are attached to the German island (never lost) and a warning is shown', async () => {
    const j = (x: unknown) => strToU8(JSON.stringify(x));
    const blob = new Blob([zipSync({
      'manifest.json': j({ app: 'mini-library', formatVersion: 2, dexieVersion: 4, exportedAt: '2026-03-10T10:00:00.000Z', includesMusic: false, counts: {} }),
      'data/vocab.json': j([{ id: 'v', islandId: 'ghost', lemma: 'x', type: 'other', meaning: 'm', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1 }]),
    })]);
    const p = await parseBackup(blob);
    expect(p.warnings.join(' ')).toMatch(/island/i);
    await runImport(p, 'replace');
    expect((await db.vocab.get('v'))!.islandId).toBe(DEFAULT_ISLAND_ID);
    expect((await db.islands.get(DEFAULT_ISLAND_ID))).toBeDefined();
  });
});
