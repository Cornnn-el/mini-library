import { describe, expect, it } from 'vitest';
import {
  APP_NAME, FORMAT_VERSION, TABLE_NAMES, buildManifest, fileIdFromPath, filePath, jsonPath, migrateBackup, parseBlobPath,
  trackAudioPath, trackCoverPath, validateManifest, type RawBackup,
} from './format';

const counts = Object.fromEntries(TABLE_NAMES.map((t) => [t, 0])) as Record<(typeof TABLE_NAMES)[number], number>;

describe('manifest', () => {
  it('builds with app name, versions, timestamp, counts and the music flag', () => {
    const m = buildManifest({ dexieVersion: 3, now: new Date('2026-03-10T10:00:00Z'), counts: { ...counts, vocab: 4 }, includesMusic: false });
    expect(m).toEqual({ app: APP_NAME, formatVersion: FORMAT_VERSION, dexieVersion: 3, exportedAt: '2026-03-10T10:00:00.000Z', counts: { ...counts, vocab: 4 }, includesMusic: false });
    expect(FORMAT_VERSION).toBe(1);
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
