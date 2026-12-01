import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newPage } from '../db/db';
import { saveSettings } from '../tracker/review/repo';
import { normalizeSettings } from '../tracker/review/settings';
import { DEFAULT_ISLAND_ID } from './model';
import { createIsland, deleteIsland, ensureDefaultIsland, islandCounts, listIslands, resolveActive, saveActiveIsland, setArchived, updateIsland } from './repo';
import { useIslands } from './store';

const TABLES = ['islands', 'pages', 'files', 'tracks', 'player', 'vocab', 'cards', 'reviews', 'studyLog', 'settings'] as const;
const wipe = () => Promise.all(TABLES.map((t) => (db as any)[t].clear()));
const blob = () => new Blob([new Uint8Array([1, 2, 3])]);
const word = (id: string, islandId: string, extra: object = {}) => ({ id, islandId, lemma: id, type: 'other' as const, meaning: 'm', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, ...extra });

beforeEach(async () => { await wipe(); });

describe('ensureDefaultIsland', () => {
  it('creates the German island once, even when called twice at the same time', async () => {
    await Promise.all([ensureDefaultIsland(), ensureDefaultIsland()]);
    const list = await listIslands();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: DEFAULT_ISLAND_ID, name: 'German', languageCode: 'de', buildingName: 'Bibliothek' });
  });
  it('does not add German again when other islands exist', async () => {
    await createIsland({ name: 'Chemistry', kind: 'topic', themeId: 'mediterranean', buildingName: 'Lab' });
    await ensureDefaultIsland();
    expect((await listIslands()).map((i) => i.name)).toEqual(['Chemistry']);
  });
});

describe('createIsland / update / archive', () => {
  it('appends in order and fills id, seed and times', async () => {
    await ensureDefaultIsland();
    const a = await createIsland({ name: 'Japanese', kind: 'language', languageCode: 'ja', themeId: 'japan', buildingName: 'Dojo' });
    const b = await createIsland({ name: 'Chemistry', kind: 'topic', themeId: 'mediterranean', buildingName: 'Biblioteca' });
    expect([a.order, b.order]).toEqual([1, 2]);
    expect(typeof a.seed).toBe('number');
    expect(a).toMatchObject({ archived: false, languageCode: 'ja', kind: 'language' });
    expect(b.languageCode).toBeUndefined();
    expect((await listIslands()).map((i) => i.name)).toEqual(['German', 'Japanese', 'Chemistry']);
  });
  it('rename updates the name and the time', async () => {
    await ensureDefaultIsland();
    const before = (await listIslands())[0].updatedAt;
    await new Promise((r) => setTimeout(r, 3));
    await updateIsland(DEFAULT_ISLAND_ID, { name: 'Deutsch', buildingName: 'Bücherei' });
    const i = (await listIslands())[0];
    expect(i).toMatchObject({ name: 'Deutsch', buildingName: 'Bücherei' });
    expect(i.updatedAt).toBeGreaterThan(before);
  });
  it('the last open island cannot be archived', async () => {
    await ensureDefaultIsland();
    await expect(setArchived(DEFAULT_ISLAND_ID, true)).rejects.toThrow(/last/i);
    const b = await createIsland({ name: 'B', kind: 'topic', themeId: 'german', buildingName: 'B' });
    await setArchived(DEFAULT_ISLAND_ID, true);
    expect((await listIslands())[0].archived).toBe(true);
    await expect(setArchived(b.id, true)).rejects.toThrow(/last/i);
    await setArchived(DEFAULT_ISLAND_ID, false);
    expect((await listIslands())[0].archived).toBe(false);
  });
});

describe('resolveActive', () => {
  const isl = (id: string, order: number, archived = false) => ({ id, order, archived }) as never;
  it('uses the saved island when it exists and is open', () => expect(resolveActive([isl('a', 0), isl('b', 1)], 'b')).toBe('b'));
  it('falls back to the first open island for a missing, archived or unset id', () => {
    const list = [isl('a', 0, true), isl('b', 1), isl('c', 2)];
    expect(resolveActive(list, 'a')).toBe('b');
    expect(resolveActive(list, 'zzz')).toBe('b');
    expect(resolveActive(list, undefined)).toBe('b');
  });
  it('orders by the order field, not by list position', () => expect(resolveActive([isl('x', 5), isl('y', 1)], undefined)).toBe('y'));
});

describe('settings keep activeIslandId', () => {
  it('normalizeSettings passes it through and drops junk', () => {
    expect(normalizeSettings({ activeIslandId: 'i1' }).activeIslandId).toBe('i1');
    expect(normalizeSettings({ activeIslandId: '' as never }).activeIslandId).toBeUndefined();
    expect(normalizeSettings({ activeIslandId: 7 as never }).activeIslandId).toBeUndefined();
  });
  it('saving other settings never drops activeIslandId or lastBackupAt', async () => {
    await saveActiveIsland('isl-1');
    await db.settings.update('main', { lastBackupAt: 55 });
    await saveSettings({ ...normalizeSettings(await db.settings.get('main')), newPerDay: 3, activeIslandId: undefined, lastBackupAt: undefined });
    const row = (await db.settings.get('main'))!;
    expect(row).toMatchObject({ newPerDay: 3, activeIslandId: 'isl-1', lastBackupAt: 55 });
  });
  it('saveActiveIsland creates the row with defaults when none exists and keeps other values', async () => {
    await saveActiveIsland('a');
    expect((await db.settings.get('main'))).toMatchObject({ activeIslandId: 'a', newPerDay: 10 });
    await db.settings.update('main', { newPerDay: 4 });
    await saveActiveIsland('b');
    expect((await db.settings.get('main'))).toMatchObject({ activeIslandId: 'b', newPerDay: 4 });
  });
});

describe('deleteIsland', () => {
  async function setup() {
    await ensureDefaultIsland();
    const other = await createIsland({ name: 'Chem', kind: 'topic', themeId: 'german', buildingName: 'Lab' });
    await db.files.bulkAdd([
      { id: 'only-note', name: 'a', type: 'image/png', blob: blob() }, { id: 'shared', name: 'b', type: 'image/png', blob: blob() },
      { id: 'cover', name: 'c', type: 'image/png', blob: blob() }, { id: 'vaudio', name: 'd', type: 'audio/mpeg', blob: blob() },
      { id: 'vkeep', name: 'e', type: 'audio/mpeg', blob: blob() }, { id: 'global', name: 'f', type: 'image/png', blob: blob() },
    ]);
    const p1 = { ...newPage(other.id, 'chem 1'), content: [{ type: 'image', props: { url: 'dexie:only-note' } }, { type: 'image', props: { url: 'dexie:shared' } }], coverFileId: 'cover' };
    const p2 = { ...newPage(other.id, 'chem sub', p1.id), content: [] };
    const g1 = { ...newPage(DEFAULT_ISLAND_ID, 'de 1'), content: [{ type: 'image', props: { url: 'dexie:shared' } }] };
    await db.pages.bulkAdd([p1, p2, g1]);
    await db.vocab.bulkAdd([word('cw', other.id, { audioFileId: 'vaudio' }), word('gw', DEFAULT_ISLAND_ID, { audioFileId: 'vkeep' })]);
    await db.cards.bulkAdd([{ id: 'cc', islandId: other.id, vocabId: 'cw', key: 'recognition', kind: 'recognition', state: 'new', due: 1, suspended: false, createdAt: 1 }, { id: 'gc', islandId: DEFAULT_ISLAND_ID, vocabId: 'gw', key: 'recognition', kind: 'recognition', state: 'new', due: 1, suspended: false, createdAt: 1 }]);
    await db.reviews.bulkAdd([{ id: 'cr', islandId: other.id, cardId: 'cc', vocabId: 'cw', ts: 5, rating: 3, mode: 'scheduled', ms: 1 }, { id: 'gr', islandId: DEFAULT_ISLAND_ID, cardId: 'gc', vocabId: 'gw', ts: 6, rating: 3, mode: 'scheduled', ms: 1 }]);
    await db.studyLog.bulkAdd([{ id: 'cl', islandId: other.id, date: '2026-01-01' }, { id: 'gl', islandId: DEFAULT_ISLAND_ID, date: '2026-01-01' }]);
    return other;
  }
  it('counts what would go', async () => {
    const o = await setup();
    expect(await islandCounts(o.id)).toEqual({ pages: 2, vocab: 1, reviews: 1 });
  });
  it('removes the island and everything in it, and only that', async () => {
    const o = await setup();
    await deleteIsland(o.id);
    expect((await listIslands()).map((i) => i.id)).toEqual([DEFAULT_ISLAND_ID]);
    expect((await db.pages.toArray()).map((p) => p.title)).toEqual(['de 1']);
    expect((await db.vocab.toArray()).map((v) => v.id)).toEqual(['gw']);
    expect((await db.cards.toArray()).map((v) => v.id)).toEqual(['gc']);
    expect((await db.reviews.toArray()).map((v) => v.id)).toEqual(['gr']);
    expect((await db.studyLog.toArray()).map((v) => v.id)).toEqual(['gl']);
  });
  it('deletes orphaned files but keeps files other pages or words still use', async () => {
    const o = await setup();
    await deleteIsland(o.id);
    expect((await db.files.toArray()).map((f) => f.id).sort()).toEqual(['global', 'shared', 'vkeep']);
  });
  it('refuses to delete the last open island', async () => {
    await ensureDefaultIsland();
    await expect(deleteIsland(DEFAULT_ISLAND_ID)).rejects.toThrow(/last/i);
    expect(await listIslands()).toHaveLength(1);
  });
});

describe('island store', () => {
  it('init picks the saved island; switching is blocked while a review is active', async () => {
    await ensureDefaultIsland();
    const b = await createIsland({ name: 'B', kind: 'topic', themeId: 'german', buildingName: 'B' });
    await saveActiveIsland(b.id);
    await useIslands.getState().init(true);
    expect(useIslands.getState().activeId).toBe(b.id);
    useIslands.getState().setReviewActive(true);
    expect(await useIslands.getState().switchTo(DEFAULT_ISLAND_ID)).toEqual({ ok: false, reason: 'review' });
    expect(useIslands.getState().activeId).toBe(b.id);
    useIslands.getState().setReviewActive(false);
    expect(await useIslands.getState().switchTo(DEFAULT_ISLAND_ID)).toEqual({ ok: true });
    expect(useIslands.getState().activeId).toBe(DEFAULT_ISLAND_ID);
    expect((await db.settings.get('main'))!.activeIslandId).toBe(DEFAULT_ISLAND_ID);
  });
  it('creating an island switches to it; deleting the active one falls back to another', async () => {
    await ensureDefaultIsland();
    await useIslands.getState().init(true);
    const j = await useIslands.getState().create({ name: 'Japanese', kind: 'language', languageCode: 'ja', themeId: 'japan', buildingName: 'Dojo' });
    expect(useIslands.getState().activeId).toBe(j.id);
    await useIslands.getState().remove(j.id);
    expect(useIslands.getState().activeId).toBe(DEFAULT_ISLAND_ID);
    expect(useIslands.getState().islands).toHaveLength(1);
  });
});
