import { MAX_ISLANDS } from '../config';
import { pickSlotForNew, type SlotRow } from './slots';

/** Dock id of the uncharted island. No island row can have it (rows use UUIDs). */
export const UNCHARTED_ID = 'uncharted';

/**
 * Slot where the uncharted island floats: nowhere when eight islands are open, otherwise exactly the slot a new
 * island would get (the first one nobody holds, or an archived island's when the ring is full). Using the creation
 * rule keeps "chart this island" and the island that appears in the same place.
 */
export function unchartedSlot(rows: SlotRow[]): number | null {
  if (rows.filter((r) => !r.archived).length >= MAX_ISLANDS) return null;
  return pickSlotForNew(rows)?.slot ?? null;
}
