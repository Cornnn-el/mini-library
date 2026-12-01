import { db, newPage, type PageRow } from '../db/db';
import { deleteFileIds } from '../db/files';
import { descendantIds, fileIdsOfPage, nextOrder, orphanedFileIds, planMove, planShift, type OrderChange } from './tree';

/** Write the rows that a move or shift changed. One transaction, so a crash never leaves half a reorder. */
export async function applyChanges(changes: OrderChange[]) {
  if (!changes.length) return;
  const now = Date.now();
  await db.transaction('rw', db.pages, async () => {
    for (const c of changes) await db.pages.update(c.id, { parentId: c.parentId, order: c.order, updatedAt: now });
  });
}

export const movePage = async (pages: PageRow[], id: string, parentId: string | null) => {
  const changes = planMove(pages, id, parentId);
  await applyChanges(changes);
  return changes;
};

export const shiftPage = async (pages: PageRow[], id: string, dir: -1 | 1) => {
  const changes = planShift(pages, id, dir);
  await applyChanges(changes);
  return changes;
};

/** New page at the end of a level. */
export async function addPage(islandId: string, pages: PageRow[], parentId: string | null, title = 'Untitled') {
  const page = newPage(islandId, title, parentId, nextOrder(pages, parentId));
  await db.pages.add(page);
  return page;
}

/** How many pages a delete would remove (the page and everything below it). */
export const subtreeSize = (pages: PageRow[], id: string) => descendantIds(pages, id).size + 1;

/**
 * Delete a page and all of its subpages. Files used only by those pages (note images, covers) go too;
 * files that vocabulary words or other pages still use stay. Returns the removed page ids.
 */
export async function deletePageTree(id: string): Promise<string[]> {
  return db.transaction('rw', [db.pages, db.vocab, db.files], async () => {
    const [all, vocab] = await Promise.all([db.pages.toArray(), db.vocab.toArray()]);
    const page = all.find((p) => p.id === id);
    if (!page) return [];
    const mine = all.filter((p) => p.islandId === page.islandId);
    const gone = descendantIds(mine, id);
    gone.add(id);
    const used = new Set<string>();
    vocab.forEach((v) => { if (v.audioFileId) used.add(v.audioFileId); if (v.imageFileId) used.add(v.imageFileId); });
    const files = orphanedFileIds(all, gone, used);
    await db.pages.bulkDelete([...gone]);
    await deleteFileIds(files);
    return [...gone];
  });
}

/** Replace or remove a page cover. The old file is deleted unless another page uses it. */
export async function setCover(id: string, fileId: string | undefined) {
  await db.transaction('rw', [db.pages, db.files], async () => {
    const page = await db.pages.get(id);
    if (!page) return;
    const old = page.coverFileId;
    // update() touches only these fields, so a note save that is racing with this call is never overwritten
    await db.pages.update(id, { coverFileId: fileId, updatedAt: Date.now() });
    if (old && old !== fileId) {
      const others = (await db.pages.toArray()).filter((p) => p.id !== id && fileIdsOfPage(p).includes(old));
      if (!others.length) await deleteFileIds([old]);
    }
  });
}

export async function setIcon(id: string, icon: string) {
  const e = icon.trim();
  await db.pages.update(id, { icon: e ? Array.from(e).slice(0, 2).join('') : undefined, updatedAt: Date.now() });
}
