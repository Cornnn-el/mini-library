import { create } from 'zustand';
import { db, type VocabRow } from '../../db/db';
import type { WordStatus } from './cards';
import type { ImportVocab, PreviewRow } from './csv';
import { vocabFromImport } from './model';
import { activeIslandId, getPack } from '../../islands/store';
import { deleteVocab, loadStatuses, saveVocab } from './repo';

interface VocabState {
  items: VocabRow[];
  statuses: Record<string, WordStatus>;
  loaded: boolean;
  load: () => Promise<void>;
  save: (v: VocabRow) => Promise<void>;
  remove: (v: VocabRow) => Promise<void>;
  importRows: (rows: PreviewRow[], policy: 'skip' | 'overwrite') => Promise<{ added: number; updated: number; skipped: number }>;
}

export const useVocab = create<VocabState>((set, get) => ({
  items: [], statuses: {}, loaded: false,

  async load() {
    const islandId = activeIslandId();
    const items = await db.vocab.where('islandId').equals(islandId).toArray();
    set({ items, statuses: await loadStatuses(items, islandId), loaded: true });
  },

  async save(v) {
    if (!v.islandId) v = { ...v, islandId: activeIslandId() };
    const status = await saveVocab(v, getPack());
    const { items, statuses } = get();
    const has = items.some((x) => x.id === v.id);
    set({ items: has ? items.map((x) => (x.id === v.id ? v : x)) : [v, ...items], statuses: { ...statuses, [v.id]: status } });
  },

  async remove(v) {
    await deleteVocab(v);
    const { items, statuses } = get();
    const { [v.id]: _gone, ...rest } = statuses;
    set({ items: items.filter((x) => x.id !== v.id), statuses: rest });
  },

  async importRows(rows, policy) {
    const byId = new Map(get().items.map((v) => [v.id, v]));
    let added = 0, updated = 0, skipped = 0;
    const todo: VocabRow[] = [];
    for (const r of rows) {
      if (!r.data || r.errors.length) { skipped++; continue; }
      if (r.duplicateOf === 'file' || (r.duplicateOf && policy === 'skip')) { skipped++; continue; }
      const prev = r.duplicateOf ? byId.get(r.duplicateOf) : undefined;
      todo.push(vocabFromImport(r.data as ImportVocab, prev, Date.now(), crypto.randomUUID(), activeIslandId()));
      if (prev) updated++; else added++;
    }
    for (const v of todo) await saveVocab(v, getPack()); // one transaction per word keeps cards consistent
    await get().load();
    return { added, updated, skipped };
  },
}));
