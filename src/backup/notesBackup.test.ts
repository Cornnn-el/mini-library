import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { db, type PageRow } from '../db/db';
import { DEFAULT_ISLAND_ID, defaultGermanIsland } from '../islands/model';
import { TABLE_NAMES } from './format';
import { exportBackup } from './exporter';
import { parseBackup, runImport } from './importer';
import { ensureNotesIndex, notesSearch, backlinksOfPage, mentionsOfWord, resetNotesIndex } from '../notes/data';

const I1 = DEFAULT_ISLAND_ID;
const wipe = () => Promise.all(TABLE_NAMES.map((t) => (db as any)[t].clear()));

const content = [
  { type: 'callout', props: { variant: 'rule', icon: '📐' }, content: [{ type: 'text', text: 'Verb zweite Stelle', styles: {} }] },
  { type: 'paragraph', content: [
    { type: 'text', text: 'Siehe ', styles: {} },
    { type: 'pageLink', props: { pageId: 'p2' } },
    { type: 'text', text: ' und ', styles: {} },
    { type: 'wordLink', props: { wordId: 'v1' } },
  ] },
];
const mk = (id: string, title: string, extra: Partial<PageRow> = {}): PageRow =>
  ({ id, title, content: [], createdAt: 1, updatedAt: 2, islandId: I1, parentId: null, order: 0, ...extra });

async function fill() {
  await db.islands.add({ ...defaultGermanIsland(1000), id: I1 });
  await db.pages.bulkAdd([
    mk('p1', 'Source', { content, fontStyle: 'serif', smallText: true, fullWidth: true, toc: true }),
    mk('p2', 'Target', { order: 1 }),
  ]);
  await db.vocab.add({ id: 'v1', islandId: I1, lemma: 'Haus', type: 'noun', meaning: 'house', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, article: 'das' });
}

beforeEach(async () => { await wipe(); resetNotesIndex(); });

describe('Phase 10 content in backups', () => {
  it('callouts, chips and page settings survive export and replace import unchanged', async () => {
    await fill();
    const blob = await exportBackup({ includeMusic: false });
    await wipe();
    await runImport(await parseBackup(blob), 'replace');
    const p = await db.pages.get('p1');
    expect(p?.content).toEqual(content);
    expect([p?.fontStyle, p?.smallText, p?.fullWidth, p?.toc]).toEqual(['serif', true, true, true]);
  });

  it('merge keeps the settings of pages that only exist in the backup', async () => {
    await fill();
    const blob = await exportBackup({ includeMusic: false });
    await db.pages.delete('p1');
    await runImport(await parseBackup(blob), 'merge');
    expect((await db.pages.get('p1'))?.fontStyle).toBe('serif');
  });

  it('a pre-Phase-10 page (no settings, no new blocks) still imports and has no stray fields', async () => {
    await fill();
    await db.pages.put(mk('old', 'Old', { content: [{ type: 'paragraph', content: 'hi' }] as any }));
    const blob = await exportBackup({ includeMusic: false });
    await wipe();
    await runImport(await parseBackup(blob), 'replace');
    const old: any = await db.pages.get('old');
    expect(old.fontStyle).toBeUndefined();
    expect('toc' in old).toBe(false);
  });

  it('search and backlink indexes are never exported', async () => {
    await fill();
    await ensureNotesIndex();
    const files = Object.keys(unzipSync(new Uint8Array(await (await exportBackup({ includeMusic: false })).arrayBuffer())));
    expect(files.filter((f) => /index|backlink|search/i.test(f))).toEqual([]);
  });

  it('after import the derived indexes match the restored data once reset', async () => {
    await fill();
    const blob = await exportBackup({ includeMusic: false });
    await ensureNotesIndex();
    await wipe();
    await runImport(await parseBackup(blob), 'replace');
    resetNotesIndex();
    await ensureNotesIndex();
    expect(backlinksOfPage('p2', I1)).toEqual(['p1']);
    expect(mentionsOfWord('v1', I1)).toEqual(['p1']);
    expect(notesSearch('zweite', { islandId: I1 }).length).toBeGreaterThan(0);
  });
});
