import { describe, expect, it } from 'vitest';
import { DEFAULT_ISLAND_ID } from '../islands/model';
import {
  APP_NAME, FORMAT_VERSION, TABLE_NAMES, buildManifest, fileIdFromPath, filePath, jsonPath, migrateBackup, parseBlobPath,
  trackAudioPath, trackCoverPath, validateManifest, type RawBackup,
} from './format';

const counts = Object.fromEntries(TABLE_NAMES.map((t) => [t, 0])) as Record<(typeof TABLE_NAMES)[number], number>;

describe('manifest', () => {
  it('builds with app name, versions, timestamp, counts and the music flag', () => {
    const m = buildManifest({ dexieVersion: 3, now: new Date('2026-03-10T10:00:00Z'), counts: { ...counts, vocab: 4 }, includesMusic: false });
    expect(m).toEqual({ app: APP_NAME, formatVersion: FORMAT_VERSION, dexieVersion: 3, exportedAt: '2026-03-10T10:00:00.000Z', counts: { ...counts, vocab: 4 }, includesMusic: false });
    expect(FORMAT_VERSION).toBe(2);
  });
  it('validates a good manifest', () => {
    const m = buildManifest({ dexieVersion: 3, now: new Date(), counts, includesMusic: true });
    expect(validateManifest(JSON.parse(JSON.stringify(m)))).toEqual({ ok: true, manifest: m });
  });
  it.each([
    [null, /not a Mini Library backup/],
    [{ app: 'other', formatVersion: 1 }, /not a Mini Library backup/],
    [{ app: APP_NAME }, /format version/i],
    [{ app: APP_NAME, formatVersion: 'x' }, /format version/i],
    [{ app: APP_NAME, formatVersion: 0 }, /format version/i],
  ])('rejects %j', (raw, msg) => {
    const r = validateManifest(raw);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
  });
  it('gives a clear message for a newer format version', () => {
    const r = validateManifest({ app: APP_NAME, formatVersion: FORMAT_VERSION + 1, counts });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/newer version.*update/i);
  });
  it('is tolerant of missing optional parts (counts, dexieVersion, music flag, date)', () => {
    const r = validateManifest({ app: APP_NAME, formatVersion: 1 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.manifest).toMatchObject({ counts, includesMusic: false, dexieVersion: 0 });
  });
});

describe('migrateBackup (hook)', () => {
  const raw = (): RawBackup => ({ manifest: buildManifest({ dexieVersion: 3, now: new Date(), counts, includesMusic: false }), tables: { vocab: [{ id: 'a' }] } });
  it('does nothing when already current', () => {
    const r = raw();
    expect(migrateBackup(r, 1, 1)).toEqual(r);
  });
  it('runs each step in order from the old version up', () => {
    const calls: number[] = [];
    const steps = {
      1: (b: RawBackup) => { calls.push(1); return { ...b, tables: { ...b.tables, vocab: [{ id: 'a', v2: true }] } }; },
      2: (b: RawBackup) => { calls.push(2); return { ...b, tables: { ...b.tables, vocab: [{ id: 'a', v2: true, v3: true }] } }; },
    };
    const out = migrateBackup(raw(), 1, 3, steps);
    expect(calls).toEqual([1, 2]);
    expect(out.tables.vocab).toEqual([{ id: 'a', v2: true, v3: true }]);
  });
  it('fails clearly if a step is missing', () => {
    expect(() => migrateBackup(raw(), 1, 2, {})).toThrow(/no migration/i);
  });
});

describe('built-in v1 -> v2 migration (islands)', () => {
  const v1 = (): RawBackup => ({
    manifest: { ...buildManifest({ dexieVersion: 3, now: new Date('2026-03-10T10:00:00Z'), counts, includesMusic: false }), formatVersion: 1 },
    tables: {
      pages: [{ id: 'late', title: 'L', content: [], createdAt: 30, updatedAt: 31 }, { id: 'early', title: 'E', content: [], createdAt: 10, updatedAt: 11 }],
      vocab: [{ id: 'v', lemma: 'x' }], cards: [{ id: 'c', vocabId: 'v' }], reviews: [{ id: 'r' }], studyLog: [{ id: 's', date: '2026-01-01' }],
      tracks: [{ id: 't' }], files: [{ id: 'f' }],
    },
  });
  it('puts every island-scoped row on the default German island and gives pages a place in the tree', () => {
    const out = migrateBackup(v1(), 1, 2);
    for (const t of ['vocab', 'cards', 'reviews', 'studyLog'] as const) expect(out.tables[t]![0].islandId, t).toBe(DEFAULT_ISLAND_ID);
    expect(out.tables.pages!.map((p) => [p.id, p.islandId, p.parentId, p.order])).toEqual([['late', DEFAULT_ISLAND_ID, null, 1], ['early', DEFAULT_ISLAND_ID, null, 0]]);
    expect(out.tables.tracks![0]).toEqual({ id: 't' });
    expect(out.tables.files![0]).toEqual({ id: 'f' });
  });
  it('adds the German island with updatedAt 0, so it never overrides an island the app already has', () => {
    const out = migrateBackup(v1(), 1, 2);
    expect(out.tables.islands).toHaveLength(1);
    expect(out.tables.islands![0]).toMatchObject({ id: DEFAULT_ISLAND_ID, name: 'German', languageCode: 'de', themeId: 'german', buildingName: 'Bibliothek', updatedAt: 0, createdAt: Date.parse('2026-03-10T10:00:00Z') });
  });
  it('updates the manifest version', () => expect(migrateBackup(v1(), 1, 2).manifest.formatVersion).toBe(2));
  it('keeps rows that already have an island', () => {
    const b = v1(); b.tables.vocab = [{ id: 'v', islandId: 'other' }];
    expect(migrateBackup(b, 1, 2).tables.vocab![0].islandId).toBe('other');
  });
});

describe('zip paths <-> ids', () => {
  it('round-trips ordinary and awkward ids', () => {
    for (const id of ['3f2b8c1e-0000-4000-8000-123456789abc', 'a b/c', 'ü.audio', '../x']) {
      expect(fileIdFromPath(filePath(id))).toBe(id);
      expect(parseBlobPath(trackAudioPath(id))).toEqual({ kind: 'trackAudio', id });
      expect(parseBlobPath(trackCoverPath(id))).toEqual({ kind: 'trackCover', id });
      expect(parseBlobPath(filePath(id))).toEqual({ kind: 'file', id });
    }
  });
  it('encoded names never contain a path separator or dot-dot segment', () => {
    for (const p of [filePath('../../etc/passwd'), trackAudioPath('a/b')]) {
      expect(p.split('/').length).toBe(2);
      expect(p).not.toMatch(/\.\.\//);
    }
  });
  it('json paths and unknown paths', () => {
    expect(jsonPath('vocab')).toBe('data/vocab.json');
    expect(parseBlobPath('data/vocab.json')).toBeNull();
    expect(parseBlobPath('manifest.json')).toBeNull();
  });
});
