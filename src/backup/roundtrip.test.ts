import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { db, type CardRow, type IslandRow, type PageRow, type ReviewRow, type TrackRow, type VocabRow } from '../db/db';
import { DEFAULT_ISLAND_ID, defaultGermanIsland } from '../islands/model';
import { TABLE_NAMES } from './format';
import { estimateSizes, exportBackup } from './exporter';
import { deleteAllData, parseBackup, previewImport, runImport } from './importer';

const bytes = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + seed) & 255);
const toArr = async (b: Blob) => ({ type: b.type, data: Array.from(new Uint8Array(await b.arrayBuffer())) });

const AUDIO = bytes(70_000, 3);
const COVER = bytes(900, 9);
const ATTACH = bytes(300, 5);

const I1 = DEFAULT_ISLAND_ID, I2 = 'isl-ja';
const island = (id: string, name: string, order: number, updatedAt: number, extra: Partial<IslandRow> = {}): IslandRow =>
  ({ ...defaultGermanIsland(1000), id, name, order, updatedAt, slot: order, ...extra });
const page = (id: string, title: string, updatedAt: number, extra: Partial<PageRow> = {}): PageRow =>
  ({ id, title, content: [{ type: 'paragraph', content: title }, { type: 'image', props: { url: 'dexie:file-1' } }], createdAt: 1000, updatedAt, islandId: I1, parentId: null, order: 0, ...extra });
const vocab = (id: string, lemma: string, updatedAt: number, extra: Partial<VocabRow> = {}): VocabRow => ({ id, islandId: I1, lemma, type: 'noun', meaning: 'm-' + lemma, notes: '', tags: ['a1'], examples: [{ de: 'Ein ' + lemma }], suspended: false, createdAt: 1000, updatedAt, article: 'das', audioFileId: 'file-1', ...extra });
const card = (id: string, vocabId: string, lastReview?: number, islandId = I1): CardRow => ({
  id, islandId, vocabId, key: 'recognition', kind: 'recognition', state: 'review', due: 5000, suspended: false, createdAt: 1000,
  ...(lastReview ? { stability: 3.2, difficulty: 5.1, elapsedDays: 2, scheduledDays: 4, learningSteps: 0, reps: 3, lapses: 1, lastReview } : {}),
});
const review = (id: string, cardId: string): ReviewRow => ({ id, islandId: I1, cardId, vocabId: 'v1', ts: 2000, rating: 3, mode: 'scheduled', ms: 1200, prevState: 'review' });

async function fill() {
  await db.islands.bulkAdd([island(I1, 'German', 0, 5000), island(I2, 'Japanese', 1, 5500, { kind: 'language', languageCode: 'ja', themeId: 'japan', buildingName: 'Dojo', seed: 42 })]);
  await db.pages.bulkAdd([page('p1', 'One', 5000, { icon: '📘', coverFileId: 'file-1' }), page('p2', 'Two', 6000, { parentId: 'p1', order: 0 })]);
  await db.files.add({ id: 'file-1', name: 'pic.png', type: 'image/png', blob: new Blob([ATTACH], { type: 'image/png' }) });
  const t: TrackRow = { id: 't1', title: 'Song', artist: 'Band', audio: new Blob([AUDIO], { type: 'audio/mpeg' }), cover: new Blob([COVER], { type: 'image/png' }), palette: ['#112233', '#445566'], addedAt: 777 };
  await db.tracks.add(t);
  await db.player.put({ id: 'state', currentId: 't1', volume: 0.4, position: 12.5 });
  await db.vocab.bulkAdd([vocab('v1', 'Haus', 4000), vocab('v2', 'Baum', 4100), vocab('v3', 'たべる', 4200, { islandId: I2, reading: 'taberu', article: undefined, audioFileId: undefined })]);
  await db.cards.bulkAdd([card('c1', 'v1', 3000), card('c2', 'v2'), card('c3', 'v3', undefined, I2)]);
  await db.reviews.bulkAdd([review('r1', 'c1'), review('r2', 'c1'), review('r3', 'c1')]);
  await db.studyLog.bulkAdd([{ id: 's1', islandId: I1, date: '2026-03-01', minutes: 20, category: 'grammar', note: 'Artikel' }, { id: 's2', islandId: I1, date: '2026-03-02' }, { id: 's3', islandId: I2, date: '2026-03-03', minutes: 5 }]);
  await db.settings.put({ id: 'main', newPerDay: 7, maxReviewsPerDay: 150, desiredRetention: 0.88, lenientUmlaut: false, rolloverHour: 3, autoplayAudio: true, dailyGoal: 25 });
}

/** Everything in the DB, blobs as bytes. lastBackupAt is per device, so it is compared on its own. */
async function snapshot() {
  const out: Record<string, unknown> = {};
  for (const name of TABLE_NAMES) {
    const rows = await (db as any)[name].orderBy(':id').toArray();
    out[name] = await Promise.all(rows.map(async (r: any) => {
      const row: any = { ...r };
      for (const k of ['blob', 'audio', 'cover']) if (row[k] instanceof Blob) row[k] = await toArr(row[k]);
      if (name === 'settings') { delete row.lastBackupAt; delete row.activeIslandId; }
      return row;
    }));
  }
  return out;
}

const wipe = () => Promise.all(TABLE_NAMES.map((t) => (db as any)[t].clear()));

beforeEach(async () => { await wipe(); });

describe('export', () => {
  it('writes a zip with manifest, one JSON per table and raw blob files (no base64)', async () => {
    await fill();
    const blob = await exportBackup({ includeMusic: true });
    const z = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const manifest = JSON.parse(new TextDecoder().decode(z['manifest.json']));
    expect(manifest).toMatchObject({ app: 'mini-library', formatVersion: 2, includesMusic: true, counts: { islands: 2, pages: 2, vocab: 3, cards: 3, reviews: 3, studyLog: 3, tracks: 1, files: 1, settings: 1, player: 1 } });
    expect(manifest.dexieVersion).toBeGreaterThanOrEqual(3);
    for (const t of TABLE_NAMES) expect(z[`data/${t}.json`]).toBeDefined();
    expect(Array.from(z['files/file-1'])).toEqual(Array.from(ATTACH));
    expect(Array.from(z['tracks/t1.audio'])).toEqual(Array.from(AUDIO));
    expect(Array.from(z['tracks/t1.cover'])).toEqual(Array.from(COVER));
    expect(new TextDecoder().decode(z['data/tracks.json'])).not.toMatch(/audio":\s*"/);
    expect(JSON.parse(new TextDecoder().decode(z['data/settings.json']))[0].lastBackupAt).toBeUndefined();
    expect(JSON.parse(new TextDecoder().decode(z['data/settings.json']))[0].activeIslandId).toBeUndefined();
    const pg = JSON.parse(new TextDecoder().decode(z['data/pages.json']));
    expect(pg.find((p: PageRow) => p.id === 'p2')).toMatchObject({ islandId: I1, parentId: 'p1', order: 0 });
    expect(pg.find((p: PageRow) => p.id === 'p1')).toMatchObject({ icon: '📘', coverFileId: 'file-1' });
    expect(JSON.parse(new TextDecoder().decode(z['data/islands.json'])).map((i: IslandRow) => i.id).sort()).toEqual([I1, I2].sort());
  });

  it('without music: metadata and cover stay, audio file is left out', async () => {
    await fill();
    const z = unzipSync(new Uint8Array(await (await exportBackup({ includeMusic: false })).arrayBuffer()));
    expect(z['tracks/t1.audio']).toBeUndefined();
    expect(z['tracks/t1.cover']).toBeDefined();
    expect(JSON.parse(new TextDecoder().decode(z['manifest.json'])).includesMusic).toBe(false);
    const t = JSON.parse(new TextDecoder().decode(z['data/tracks.json']))[0];
    expect(t).toMatchObject({ id: 't1', title: 'Song', hasAudio: false });
  });

  it('a finished export stores lastBackupAt; a cancelled one does not', async () => {
    await fill();
    const ac = new AbortController();
    ac.abort();
    await expect(exportBackup({ includeMusic: true, signal: ac.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect((await db.settings.get('main'))?.lastBackupAt).toBeUndefined();
    const before = Date.now();
    await exportBackup({ includeMusic: false });
    expect((await db.settings.get('main'))!.lastBackupAt).toBeGreaterThanOrEqual(before);
  });

  it('reports progress up to 1 and estimates both sizes', async () => {
    await fill();
    const seen: number[] = [];
    await exportBackup({ includeMusic: true, onProgress: (f) => seen.push(f) });
    expect(seen.length).toBeGreaterThan(1);
    expect(seen[seen.length - 1]).toBe(1);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    const est = await estimateSizes();
    expect(est.withMusic - est.withoutMusic).toBe(AUDIO.length);
    expect(est.withoutMusic).toBeGreaterThan(ATTACH.length + COVER.length);
  });
});

describe('REPLACE round trip', () => {
  it('restores every table identically, blob bytes included', async () => {
    await fill();
    await exportBackup({ includeMusic: true }).then(async (b) => {
      const expected = await snapshot();
      await wipe();
      const parsed = await parseBackup(b);
      await runImport(parsed, 'replace');
      expect(await snapshot()).toEqual(expected);
    });
  });

  it('replaces existing data and keeps this device\'s lastBackupAt', async () => {
    await fill();
    const b = await exportBackup({ includeMusic: true });
    await db.pages.add(page('extra', 'Local only', 9));
    await db.settings.update('main', { lastBackupAt: 42, activeIslandId: I2 });
    await runImport(await parseBackup(b), 'replace');
    expect(await db.pages.get('extra')).toBeUndefined();
    expect((await db.settings.get('main'))!.lastBackupAt).toBe(42);
    expect((await db.settings.get('main'))!.activeIslandId).toBe(I2);
  });

  it('rolls everything back when a write fails midway', async () => {
    await fill();
    const b = await exportBackup({ includeMusic: true });
    await db.pages.add(page('local', 'Local only', 9));
    const before = await snapshot();
    const spy = vi.spyOn(db.vocab, 'bulkAdd').mockRejectedValueOnce(new Error('disk full'));
    await expect(runImport(await parseBackup(b), 'replace')).rejects.toThrow(/disk full/);
    spy.mockRestore();
    expect(await snapshot()).toEqual(before);
  });
});

describe('MERGE', () => {
  it('adds what is missing, keeps newer local records, never deletes, dedupes reviews', async () => {
    await fill();
    const b = await exportBackup({ includeMusic: true });
    await db.pages.update('p1', { title: 'Local newer', updatedAt: 99_999 }); // local newer: kept
    await db.pages.delete('p2');                                              // missing locally: added back
    await db.pages.add(page('p3', 'Only here', 1));                           // not in backup: kept
    await db.reviews.add(review('r9', 'c1'));                                 // local review: kept
    await db.vocab.update('v2', { meaning: 'stale', updatedAt: 1 });          // backup newer: updated
    const parsed = await parseBackup(b);
    const preview = await previewImport(parsed, 'merge');
    expect(preview.tables.pages).toMatchObject({ incoming: 2, add: 1, update: 0, skip: 1 });
    expect(preview.tables.reviews).toMatchObject({ incoming: 3, add: 0, skip: 3 });
    expect(preview.tables.vocab).toMatchObject({ add: 0, update: 1, skip: 2 });
    await runImport(parsed, 'merge');
    expect((await db.pages.get('p1'))!.title).toBe('Local newer');
    expect((await db.pages.get('p2'))!.title).toBe('Two');
    expect(await db.pages.get('p3')).toBeDefined();
    expect(await db.reviews.count()).toBe(4);
    expect((await db.vocab.get('v2'))!.meaning).toBe('m-Baum');
    await runImport(parsed, 'merge'); // second run changes nothing
    expect(await db.reviews.count()).toBe(4);
    expect(await db.pages.count()).toBe(3);
  });

  it('with two islands: each island keeps its newer name, missing islands and their rows come back, nothing is deleted', async () => {
    await fill();
    const b = await exportBackup({ includeMusic: false });
    await db.islands.update(I1, { name: 'Old German', updatedAt: 1 });            // backup newer: updated
    await db.islands.update(I2, { name: 'Local Japanese', updatedAt: 99_999 });   // local newer: kept
    await db.islands.add(island('isl-local', 'Only here', 5, 10));                // not in backup: kept
    await db.vocab.update('v3', { reading: 'local', updatedAt: 99_999 });
    const parsed = await parseBackup(b);
    expect((await previewImport(parsed, 'merge')).tables.islands).toMatchObject({ incoming: 2, add: 0, update: 1, skip: 1 });
    await runImport(parsed, 'merge');
    expect((await db.islands.get(I1))!.name).toBe('German');
    expect((await db.islands.get(I2))!.name).toBe('Local Japanese');
    expect((await db.islands.get('isl-local'))!.name).toBe('Only here');
    expect(await db.islands.count()).toBe(3);
    expect((await db.vocab.get('v3'))!.reading).toBe('local');
    expect((await db.vocab.get('v3'))!.islandId).toBe(I2);
  });

  it('an island deleted here comes back with its words when merged from a backup', async () => {
    await fill();
    const b = await exportBackup({ includeMusic: false });
    await db.vocab.delete('v3'); await db.cards.delete('c3'); await db.islands.delete(I2);
    await runImport(await parseBackup(b), 'merge');
    expect((await db.islands.get(I2))!.languageCode).toBe('ja');
    expect((await db.vocab.get('v3'))!.islandId).toBe(I2);
  });

  it('into an empty database behaves like a restore', async () => {
    await fill();
    const b = await exportBackup({ includeMusic: true });
    const expected = await snapshot();
    await wipe();
    await runImport(await parseBackup(b), 'merge');
    expect(await snapshot()).toEqual(expected);
  });
});

describe('export without music', () => {
  it('imports the track as "audio missing" and a later full backup fills it in', async () => {
    await fill();
    const lite = await exportBackup({ includeMusic: false });
    const full = await exportBackup({ includeMusic: true });
    await wipe();
    const parsedLite = await parseBackup(lite);
    expect((await previewImport(parsedLite, 'replace')).audioMissing).toBe(1);
    await runImport(parsedLite, 'replace');
    const t = (await db.tracks.get('t1'))!;
    expect(t.audioMissing).toBe(true);
    expect(t.audio.size).toBe(0);
    expect(await toArr(t.cover)).toEqual({ type: 'image/png', data: Array.from(COVER) });
    expect(t.title).toBe('Song');

    await runImport(await parseBackup(full), 'merge');
    const t2 = (await db.tracks.get('t1'))!;
    expect(t2.audioMissing).toBeUndefined();
    expect(await toArr(t2.audio)).toEqual({ type: 'audio/mpeg', data: Array.from(AUDIO) });
  });
});

describe('validation (nothing is written)', () => {
  const zip = (files: Record<string, string | Uint8Array>) => new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])))]);
  const manifest = (over: object = {}) => JSON.stringify({ app: 'mini-library', formatVersion: 1, dexieVersion: 3, exportedAt: '2026-03-01T00:00:00.000Z', counts: {}, includesMusic: false, ...over });

  it('rejects files that are not zips, or have no manifest', async () => {
    await expect(parseBackup(new Blob(['hello']))).rejects.toThrow(/zip/i);
    await expect(parseBackup(zip({ 'data/pages.json': '[]' }))).rejects.toThrow(/manifest/i);
  });
  it('rejects a newer format with a clear message', async () => {
    await expect(parseBackup(zip({ 'manifest.json': manifest({ formatVersion: 99 }) }))).rejects.toThrow(/newer version/i);
  });
  it('rejects broken JSON and names the file', async () => {
    await expect(parseBackup(zip({ 'manifest.json': manifest(), 'data/pages.json': '{oops' }))).rejects.toThrow(/data\/pages\.json/);
  });
  it('rejects a backup whose referenced files are missing', async () => {
    const files = JSON.stringify([{ id: 'f1', name: 'a', type: 'image/png', size: 3 }]);
    await expect(parseBackup(zip({ 'manifest.json': manifest(), 'data/files.json': files }))).rejects.toThrow(/files\/f1/);
  });
  it('is tolerant: missing tables are empty, optional fields may be absent', async () => {
    const p = await parseBackup(zip({ 'manifest.json': manifest(), 'data/pages.json': JSON.stringify([{ id: 'x', title: 'T', content: [], createdAt: 1, updatedAt: 1 }]) }));
    await runImport(p, 'replace');
    expect(await db.pages.count()).toBe(1);
    expect(await db.vocab.count()).toBe(0);
  });
});

describe('deleteAllData', () => {
  it('empties every table', async () => {
    await fill();
    await deleteAllData();
    for (const t of TABLE_NAMES) expect(await (db as any)[t].count()).toBe(0);
  });
});
