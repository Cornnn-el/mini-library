import { db, type IslandKind, type IslandRow } from '../db/db';
import { deleteFileIds } from '../db/files';
import { fileIdsOfPage } from '../library/tree';
import { normalizeSettings } from '../tracker/review/settings';
import { defaultGermanIsland } from './model';

export const listIslands = () => db.islands.orderBy('order').toArray();

/** Make sure at least one island exists (a fresh install, or a restore that carried none). Safe to call twice at once. */
export async function ensureDefaultIsland(): Promise<IslandRow[]> {
  return db.transaction('rw', db.islands, async () => {
    if ((await db.islands.count()) === 0) await db.islands.put(defaultGermanIsland());
    return db.islands.orderBy('order').toArray();
  });
}

export interface NewIsland { name: string; kind: IslandKind; languageCode?: string; themeId: string; buildingName: string }

export async function createIsland(input: NewIsland): Promise<IslandRow> {
  return db.transaction('rw', db.islands, async () => {
    const all = await db.islands.toArray();
    const now = Date.now();
    const row: IslandRow = {
      id: crypto.randomUUID(), name: input.name.trim() || 'Untitled island', kind: input.kind, themeId: input.themeId,
      seed: Math.floor(Math.random() * 2 ** 31), buildingName: input.buildingName.trim(), archived: false,
      order: all.length ? Math.max(...all.map((i) => i.order)) + 1 : 0, createdAt: now, updatedAt: now,
      ...(input.kind === 'language' && input.languageCode ? { languageCode: input.languageCode } : {}),
    };
    await db.islands.add(row);
    return row;
  });
}

export async function updateIsland(id: string, patch: Partial<Pick<IslandRow, 'name' | 'buildingName' | 'themeId'>>) {
  await db.islands.update(id, { ...patch, updatedAt: Date.now() });
}

const LAST = 'This is the last open island. Create another one first.';

export async function setArchived(id: string, archived: boolean) {
  await db.transaction('rw', db.islands, async () => {
    if (archived && (await db.islands.filter((i) => !i.archived && i.id !== id).count()) === 0) throw new Error(LAST);
    await db.islands.update(id, { archived, updatedAt: Date.now() });
  });
}

/** Which island to open: the saved one if it still exists and is open, else the first open one. */
export function resolveActive(islands: Pick<IslandRow, 'id' | 'order' | 'archived'>[], saved?: string): string {
  const open = islands.filter((i) => !i.archived).sort((a, b) => a.order - b.order);
  if (saved && open.some((i) => i.id === saved)) return saved;
  return (open[0] ?? [...islands].sort((a, b) => a.order - b.order)[0])?.id ?? '';
}

/** Remember the open island in the settings row. Other settings are left as they are. */
export async function saveActiveIsland(id: string) {
  await db.transaction('rw', db.settings, async () => {
    const n = await db.settings.update('main', { activeIslandId: id });
    if (!n) await db.settings.put(normalizeSettings({ activeIslandId: id }));
  });
}

export async function islandCounts(id: string) {
  const [pages, vocab, reviews] = await Promise.all([
    db.pages.where('islandId').equals(id).count(), db.vocab.where('islandId').equals(id).count(), db.reviews.where('islandId').equals(id).count(),
  ]);
  return { pages, vocab, reviews };
}

/** Delete an island with its notes, words, cards, reviews and study log, plus files nothing else uses. */
export async function deleteIsland(id: string) {
  await db.transaction('rw', [db.islands, db.pages, db.vocab, db.cards, db.reviews, db.studyLog, db.files], async () => {
    if ((await db.islands.filter((i) => !i.archived && i.id !== id).count()) === 0) throw new Error(LAST);
    const [pages, vocab] = await Promise.all([db.pages.toArray(), db.vocab.toArray()]);
    const gone = { pages: pages.filter((p) => p.islandId === id), vocab: vocab.filter((v) => v.islandId === id) };
    const keep = { pages: pages.filter((p) => p.islandId !== id), vocab: vocab.filter((v) => v.islandId !== id) };
    const used = new Set<string>();
    keep.pages.forEach((p) => fileIdsOfPage(p).forEach((f) => used.add(f)));
    keep.vocab.forEach((v) => { if (v.audioFileId) used.add(v.audioFileId); if (v.imageFileId) used.add(v.imageFileId); });
    const candidates = new Set<string>();
    gone.pages.forEach((p) => fileIdsOfPage(p).forEach((f) => candidates.add(f)));
    gone.vocab.forEach((v) => { if (v.audioFileId) candidates.add(v.audioFileId); if (v.imageFileId) candidates.add(v.imageFileId); });
    for (const t of [db.pages, db.vocab, db.cards, db.reviews, db.studyLog]) await t.where('islandId').equals(id).delete();
    await deleteFileIds([...candidates].filter((f) => !used.has(f)));
    await db.islands.delete(id);
  });
}
