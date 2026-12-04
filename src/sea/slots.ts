import { MAX_ISLANDS } from '../config';
import { DEFAULT_ISLAND_ID } from '../islands/model';

/** The few island fields the slot rules need. */
export interface SlotRow { id: string; order: number; archived: boolean; slot?: number; updatedAt?: number }

type Log = (msg: string) => void;

export const validSlot = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < MAX_ISLANDS;
const firstFree = (used: Set<number>): number | null => {
  for (let k = 0; k < MAX_ISLANDS; k++) if (!used.has(k)) return k;
  return null;
};
const byOrder = (a: SlotRow, b: SlotRow) => a.order - b.order;

/**
 * Slots to write for islands that have none (or a broken or duplicate one). Returns only the changes.
 * Order of business: islands that already hold a valid unique slot keep it (the earlier island in `order`
 * wins a tie); the German island then takes slot 0 if it is free; everyone else takes the lowest free slot by order.
 */
export function assignMissingSlots(rows: SlotRow[], log?: Log): Map<string, number> {
  const out = new Map<string, number>();
  const used = new Set<number>();
  const pending: SlotRow[] = [];
  for (const r of [...rows].sort(byOrder)) {
    if (validSlot(r.slot) && !used.has(r.slot)) used.add(r.slot);
    else {
      if (validSlot(r.slot)) log?.(`island ${r.id} shares slot ${r.slot}; it will move`);
      pending.push(r);
    }
  }
  pending.sort((a, b) => (a.id === DEFAULT_ISLAND_ID ? -1 : b.id === DEFAULT_ISLAND_ID ? 1 : a.order - b.order));
  for (const r of pending) {
    const want = r.id === DEFAULT_ISLAND_ID && !used.has(0) ? 0 : firstFree(used);
    if (want === null) { log?.(`no free slot for island ${r.id}`); continue; }
    used.add(want);
    out.set(r.id, want);
  }
  return out;
}

/**
 * Slot for a brand-new island: the first free one. When all eight are held, an archived island gives its slot up
 * (it gets another one when it is unarchived). Null means eight open islands: the caller shows a message.
 */
export function pickSlotForNew(rows: SlotRow[]): { slot: number; evictId?: string } | null {
  const used = new Set(rows.filter((r) => validSlot(r.slot)).map((r) => r.slot as number));
  const free = firstFree(used);
  if (free !== null) return { slot: free };
  const arch = rows.filter((r) => r.archived && validSlot(r.slot)).sort((a, b) => (a.updatedAt ?? 0) - (b.updatedAt ?? 0) || a.order - b.order)[0];
  return arch ? { slot: arch.slot as number, evictId: arch.id } : null;
}

/** Slot an island gets when it comes back from the archive: its own if nobody took it, else the first free one. */
export function slotForUnarchive(rows: SlotRow[], id: string): number | null {
  const me = rows.find((r) => r.id === id);
  const used = new Set(rows.filter((r) => r.id !== id && validSlot(r.slot)).map((r) => r.slot as number));
  if (me && validSlot(me.slot) && !used.has(me.slot)) return me.slot;
  return firstFree(used);
}

/**
 * Backup import: the slot to write for every incoming island. An island that is already here keeps the slot it has
 * here. A new one keeps its own slot only if it is valid and free; otherwise it takes the first free slot.
 * With no free slot the entry is undefined (the island simply is not on the ring until a slot opens up).
 */
export function resolveImportSlots(existing: SlotRow[], incoming: SlotRow[], log?: Log): Map<string, number | undefined> {
  const out = new Map<string, number | undefined>();
  const here = new Map(existing.map((r) => [r.id, r]));
  const used = new Set(existing.filter((r) => validSlot(r.slot)).map((r) => r.slot as number));
  const fresh: SlotRow[] = [];
  for (const r of incoming) {
    const cur = here.get(r.id);
    if (cur) out.set(r.id, validSlot(cur.slot) ? cur.slot : undefined);
    else fresh.push(r);
  }
  // Unslotted islands that are already here still need one: they are handled by assignMissingSlots at startup.
  for (const r of [...fresh].sort(byOrder)) {
    if (validSlot(r.slot) && !used.has(r.slot)) { used.add(r.slot); out.set(r.id, r.slot); continue; }
    if (validSlot(r.slot)) log?.(`incoming island ${r.id} wanted slot ${r.slot}, which is taken`);
    const f = firstFree(used);
    if (f === null) { out.set(r.id, undefined); continue; }
    used.add(f); out.set(r.id, f);
  }
  return out;
}
