import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newPage, type VocabRow } from '../db/db';
import { createIsland, deleteIsland } from '../islands/repo';
import { backlinksOfPage, ensureNotesIndex, mentionsOfWord, notesSearch, resetNotesIndex, useNotes } from './data';
import { resolvePageChip, resolveWordChip } from './links';

const t = (text: string) => ({ type: 'text', text, styles: {} });
const para = (...content: unknown[]) => ({ id: crypto.randomUUID(), type: 'paragraph', props: {}, content, children: [] });
const word = (islandId: string, lemma: string, over: Partial<VocabRow> = {}): VocabRow =>
  ({ id: crypto.randomUUID(), islandId, lemma, type: 'noun', meaning: 'house', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, ...over });
const wait = () => new Promise((r) => setTimeout(r, 20)); // Dexie hooks finish on the transaction's success event

beforeEach(async () => { await db.delete(); await db.open(); resetNotesIndex(); });

describe('notes data (derived from the database)', () => {
  it('builds lazily and finds pages and words with diacritics folded', async () => {
    const a = newPage('i1', 'Straße'); a.content = [para(t('über alles'))];
    await db.pages.add(a); await db.vocab.add(word('i1', 'Haus'));
    await ensureNotesIndex();
    expect(notesSearch('strasse', { islandId: 'i1' }).map((h) => h.id)).toEqual([a.id]);
    expect(notesSearch('uber', { islandId: 'i1' }).map((h) => h.id)).toEqual([a.id]);
    expect(notesSearch('haus', { islandId: 'i1' })[0].kind).toBe('word');
  });
  it('a rename shows up in chips and search without rebuilding', async () => {
    const p = newPage('i1', 'Alt'); await db.pages.add(p);
    await ensureNotesIndex();
    expect(resolvePageChip(p.id, useNotes.getState().pages)).toMatchObject({ label: 'Alt' });
    await db.pages.update(p.id, { title: 'Neu', updatedAt: 5 }); await wait();
    expect(resolvePageChip(p.id, useNotes.getState().pages)).toMatchObject({ label: 'Neu' });
    expect(notesSearch('neu')).toHaveLength(1);
    expect(notesSearch('alt')).toHaveLength(0);
  });
  it('a word edit and a word delete reach the chips', async () => {
    const w = word('i1', 'Haus'); await db.vocab.add(w);
    await ensureNotesIndex();
    await db.vocab.update(w.id, { lemma: 'Häuschen' }); await wait();
    expect(resolveWordChip(w.id, useNotes.getState().words)).toMatchObject({ lemma: 'Häuschen' });
    await db.vocab.delete(w.id); await wait();
    expect(resolveWordChip(w.id, useNotes.getState().words)).toEqual({ deleted: true, label: 'deleted' });
  });
  it('computes backlinks from saved content and drops them when the source page is deleted', async () => {
    const target = newPage('i1', 'Target'); const w = word('i1', 'Haus');
    const src = newPage('i1', 'Source');
    src.content = [para(t('see '), { type: 'pageLink', props: { pageId: target.id } }, { type: 'wordLink', props: { wordId: w.id } })];
    await db.pages.bulkAdd([target, src]); await db.vocab.add(w);
    await ensureNotesIndex();
    expect(backlinksOfPage(target.id, 'i1')).toEqual([src.id]);
    expect(mentionsOfWord(w.id, 'i1')).toEqual([src.id]);
    await db.pages.update(src.id, { content: [para(t('no links'))] }); await wait();
    expect(backlinksOfPage(target.id, 'i1')).toEqual([]);
    await db.pages.update(src.id, { content: src.content }); await wait();
    expect(backlinksOfPage(target.id, 'i1')).toEqual([src.id]);
    await db.pages.delete(src.id); await wait();
    expect(backlinksOfPage(target.id, 'i1')).toEqual([]);
    expect(notesSearch('source')).toHaveLength(0);
  });
  it('deleting an island removes its pages, words and links from the index', async () => {
    const isl = await createIsland({ name: 'Topic', kind: 'topic', themeId: 'german', buildingName: 'B' });
    await createIsland({ name: 'Other', kind: 'topic', themeId: 'german', buildingName: 'B' });
    const a = newPage(isl.id, 'Gone page'); const w = word(isl.id, 'Gonehaus');
    await db.pages.add(a); await db.vocab.add(w);
    await ensureNotesIndex();
    expect(notesSearch('gone')).toHaveLength(2);
    await deleteIsland(isl.id); await wait();
    expect(notesSearch('gone')).toHaveLength(0);
    expect(useNotes.getState().pages.has(a.id)).toBe(false);
    expect(useNotes.getState().words.has(w.id)).toBe(false);
  });
  it('reset rebuilds from the database (after a restore the tables were replaced under the index)', async () => {
    const a = newPage('i1', 'Before'); await db.pages.add(a);
    await ensureNotesIndex();
    await db.pages.clear(); // clear() fires no per-row hooks
    const b = newPage('i1', 'After'); await db.pages.add(b);
    resetNotesIndex();
    await ensureNotesIndex();
    expect(notesSearch('before')).toHaveLength(0);
    expect(notesSearch('after')).toHaveLength(1);
  });
  it('searching everywhere returns the island of each hit', async () => {
    await db.pages.bulkAdd([newPage('i1', 'Haus eins'), newPage('i2', 'Haus zwei')]);
    await ensureNotesIndex();
    expect(notesSearch('haus').map((h) => h.islandId).sort()).toEqual(['i1', 'i2']);
  });
});
