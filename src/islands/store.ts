import { create } from 'zustand';
import type { IslandRow } from '../db/db';
import { db } from '../db/db';
import { packFor, type LanguagePack } from '../languages/packs';
import { createIsland, deleteIsland, ensureDefaultIsland, ensureSlots, listIslands, resolveActive, saveActiveIsland, setArchived, updateIsland, type NewIsland } from './repo';

export type SwitchResult = { ok: true } | { ok: false; reason: 'review' | 'missing' };

interface IslandState {
  loaded: boolean;
  islands: IslandRow[];
  activeId: string;
  /** A review session is open: switching islands would pull the cards out from under it. */
  reviewActive: boolean;
  init: (force?: boolean) => Promise<void>;
  setReviewActive: (v: boolean) => void;
  switchTo: (id: string) => Promise<SwitchResult>;
  create: (input: NewIsland) => Promise<IslandRow>;
  update: (id: string, patch: Partial<Pick<IslandRow, 'name' | 'buildingName' | 'themeId'>>) => Promise<void>;
  archive: (id: string, archived: boolean) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export const useIslands = create<IslandState>((set, get) => {
  const reload = async (keepActive = true) => {
    const islands = await listIslands();
    const saved = keepActive ? get().activeId : (await db.settings.get('main'))?.activeIslandId;
    const activeId = resolveActive(islands, saved);
    if (activeId && activeId !== get().activeId) await saveActiveIsland(activeId);
    set({ islands, activeId });
  };
  return {
    loaded: false, islands: [], activeId: '', reviewActive: false,
    async init(force = false) {
      if (get().loaded && !force) return;
      await ensureDefaultIsland();
      await ensureSlots();
      await reload(false);
      set({ loaded: true });
    },
    setReviewActive: (reviewActive) => set({ reviewActive }),
    async switchTo(id) {
      if (get().reviewActive) return { ok: false, reason: 'review' };
      const isl = get().islands.find((i) => i.id === id);
      if (!isl || isl.archived) return { ok: false, reason: 'missing' };
      await saveActiveIsland(id);
      set({ activeId: id });
      return { ok: true };
    },
    async create(input) {
      if (get().reviewActive) throw new Error('Finish or stop your review first.');
      const row = await createIsland(input);
      await saveActiveIsland(row.id);
      set({ islands: await listIslands(), activeId: row.id });
      return row;
    },
    async update(id, patch) { await updateIsland(id, patch); await reload(); },
    async archive(id, archived) { await setArchived(id, archived); await reload(); },
    async remove(id) { await deleteIsland(id); await reload(); },
  };
});

export const useActiveIsland = (): IslandRow | null => useIslands((s) => s.islands.find((i) => i.id === s.activeId) ?? null);
/** What the open island can do. German until islands have loaded, like before islands existed. */
export const usePack = (): LanguagePack => packFor(useActiveIsland());
export const getPack = (): LanguagePack => { const s = useIslands.getState(); return packFor(s.islands.find((i) => i.id === s.activeId)); };
export const activeIslandId = () => useIslands.getState().activeId;
