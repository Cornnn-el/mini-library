import { describe, expect, it } from 'vitest';
import { MAX_ISLANDS, SEA } from '../config';
import { ISLAND, slotCenter } from './layout';
import { pickSlotForNew, validSlot, type SlotRow } from './slots';
import { UNCHARTED_ID, unchartedSlot } from './uncharted';

const row = (id: string, slot: number | undefined, o: Partial<SlotRow> = {}): SlotRow => ({ id, order: Number(id.replace(/\D/g, '')) || 0, archived: false, slot, ...o });
const ring = (n: number) => Array.from({ length: n }, (_, i) => row('i' + i, i));

describe('unchartedSlot', () => {
  it('is the first free slot', () => {
    expect(unchartedSlot(ring(1))).toBe(1);
    expect(unchartedSlot([row('a', 0), row('b', 2)])).toBe(1);
    expect(unchartedSlot([])).toBe(0);
  });
  it('is null when eight islands are open', () => {
    expect(unchartedSlot(ring(MAX_ISLANDS))).toBeNull();
  });
  it('is the one remaining slot when seven are open', () => {
    expect(unchartedSlot(ring(7))).toBe(7);
  });
  it('comes back when an island is archived from a full ring, at that island\'s slot', () => {
    const rows = ring(8).map((r) => (r.id === 'i5' ? { ...r, archived: true } : r));
    expect(unchartedSlot(rows)).toBe(5);
  });
  it('comes back when an island is deleted, at the freed slot', () => {
    expect(unchartedSlot(ring(8).filter((r) => r.id !== 'i3'))).toBe(3);
  });
  it('moves to the next free slot after a creation, using the same rule the creation uses', () => {
    let rows = [row('a', 0), row('b', 1)];
    const first = unchartedSlot(rows)!;
    expect(first).toBe(pickSlotForNew(rows)!.slot);
    rows = [...rows, row('c', first)];
    expect(unchartedSlot(rows)).toBe(first + 1);
  });
  it('never sits on a slot held by an open island, for every subset of the ring', () => {
    for (let mask = 0; mask < 1 << MAX_ISLANDS; mask++) {
      const rows = Array.from({ length: MAX_ISLANDS }, (_, k) => ((mask >> k) & 1 ? row('i' + k, k) : null)).filter(Boolean) as SlotRow[];
      const s = unchartedSlot(rows);
      if (rows.length === MAX_ISLANDS) expect(s).toBeNull();
      else { expect(validSlot(s)).toBe(true); expect(rows.some((r) => r.slot === s)).toBe(false); }
    }
  });
  it('is a single value: archived islands that hold a slot are not drawn, so a free slot is preferred over theirs', () => {
    const rows = [row('a', 0), row('b', 1, { archived: true })];
    expect(unchartedSlot(rows)).toBe(2);
  });
  it('ignores open islands without a valid slot (they are not on the ring yet)', () => {
    expect(unchartedSlot([row('a', undefined), row('b', 0)])).toBe(1);
  });
  it('has an id no island row can have', () => {
    expect(UNCHARTED_ID).toBe('uncharted');
    expect(UNCHARTED_ID).not.toMatch(/^[0-9a-f]{8}-/);
  });
});

describe('ring geometry', () => {
  it('keeps every slot, with its shore, inside the soft sea boundary', () => {
    for (let k = 0; k < MAX_ISLANDS; k++) {
      const c = slotCenter(k);
      expect(Math.hypot(c.x, c.z) + ISLAND.shoreRadius).toBeLessThan(SEA.softLimit);
    }
  });
});
