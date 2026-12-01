import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, newPage, type PageRow } from '../db/db';
import { addPage, deletePageTree, movePage, setCover, setIcon, shiftPage, subtreeSize } from './repo';

const img = (fileId: string) => [{ type: 'image', props: { url: 'dexie:' + fileId }, children: [] }];
const blob = () => new Blob(['x']);

async function seed() {
  const mk = (id: string, parentId: string | null, order: number, extra: Partial<PageRow> = {}, island = 'i1') =>
    ({ ...newPage(island, id, parentId, order), id, ...extra }) as PageRow;
  await db.pages.bulkAdd([
    mk('a', null, 0), mk('a1', 'a', 0, { content: img('f1'), coverFileId: 'f2' }), mk('a2', 'a', 1), mk('b', null, 1),
    mk('o', null, 0, { content: img('f3') }, 'i2'),
  ]);
  for (const id of ['f1', 'f2', 'f3', 'f4']) await db.files.add({ id, name: id, type: 'image/png', blob: blob() });
}
const list = (island = 'i1') => db.pages.where('islandId').equals(island).toArray();

beforeEach(async () => { await db.pages.clear(); await db.files.clear(); await db.vocab.clear(); });

describe('page repo', () => {
  it('subtreeSize counts the page and everything below', async () => {
    await seed();
    expect(subtreeSize(await list(), 'a')).toBe(3);
    expect(subtreeSize(await list(), 'b')).toBe(1);
  });
  it('deletePageTree removes the subtree and its orphaned files only', async () => {
    await seed();
    await db.vocab.add({ id: 'v', islandId: 'i1', lemma: 'x', type: 'other', meaning: 'x', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, imageFileId: 'f2' });
    const gone = await deletePageTree('a');
    expect(gone.sort()).toEqual(['a', 'a1', 'a2']);
    expect((await list()).map((p) => p.id)).toEqual(['b']);
    // f1 only used by deleted page; f2 still used by a vocab word; f3 belongs to another island
    expect((await db.files.toArray()).map((f) => f.id).sort()).toEqual(['f2', 'f3', 'f4']);
    expect((await list('i2')).length).toBe(1);
  });
  it('addPage puts the new page at the end of its level', async () => {
    await seed();
    const p = await addPage('i1', await list(), 'a');
    expect(p).toMatchObject({ parentId: 'a', order: 2 });
    expect((await db.pages.get(p.id))?.title).toBe('Untitled');
  });
  it('movePage reparents and renumbers; refuses a cycle', async () => {
    await seed();
    await movePage(await list(), 'b', 'a');
    const rows = await list();
    expect(rows.find((p) => p.id === 'b')).toMatchObject({ parentId: 'a', order: 2 });
    await expect(movePage(rows, 'a', 'b')).rejects.toThrow();
  });
  it('shiftPage swaps with the neighbour', async () => {
    await seed();
    await shiftPage(await list(), 'a2', -1);
    const rows = await list();
    expect(rows.find((p) => p.id === 'a2')?.order).toBe(0);
    expect(rows.find((p) => p.id === 'a1')?.order).toBe(1);
  });
  it('setCover swaps files and deletes the old one', async () => {
    await seed();
    await setCover('a1', 'f4');
    expect((await db.pages.get('a1'))?.coverFileId).toBe('f4');
    expect(await db.files.get('f2')).toBeUndefined();
    await setCover('a1', undefined);
    expect((await db.pages.get('a1'))?.coverFileId).toBeUndefined();
    expect(await db.files.get('f4')).toBeUndefined();
  });
  it('setIcon keeps at most two characters and clears on blank', async () => {
    await seed();
    await setIcon('a', '📚extra');
    expect((await db.pages.get('a'))?.icon).toBe('📚e');
    await setIcon('a', '  ');
    expect((await db.pages.get('a'))?.icon).toBeUndefined();
  });
});
