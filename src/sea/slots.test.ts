import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_ISLAND_ID } from '../islands/model';
import { assignMissingSlots, pickSlotForNew, resolveImportSlots, slotForUnarchive, type SlotRow } from './slots';

const row = (id: string, order: number, o: Partial<SlotRow> = {}): SlotRow => ({ id, order, archived: false, ...o });
const apply = (rows: SlotRow[], m: Map<string, number>) => rows.map((r) => (m.has(r.id) ? { ...r, slot: m.get(r.id) } : r));

describe('assignMissingSlots', () => {
  it('gives the German island slot 0 even when it is not first in order', () => {
    const rows = [row('a', 0), row(DEFAULT_ISLAND_ID, 1)];
    const m = assignMissingSlots(rows);
    expect(m.get(DEFAULT_ISLAND_ID)).toBe(0);
    expect(m.get('a')).toBe(1);
  });
  it('gives existing islands the next free slots by order', () => {
    const rows = [row(DEFAULT_ISLAND_ID, 0), row('b', 2), row('a', 1), row('c', 3)];
    const m = assignMissingSlots(rows);
    expect([m.get('a'), m.get('b'), m.get('c')]).toEqual([1, 2, 3]);
  });
  it('leaves valid, unique slots alone and skips the slots that are taken', () => {
    const rows = [row(DEFAULT_ISLAND_ID, 0, { slot: 0 }), row('a', 1, { slot: 3 }), row('b', 2), row('c', 3)];
    const m = assignMissingSlots(rows);
    expect(m.has('a')).toBe(false);
    expect([m.get('b'), m.get('c')]).toEqual([1, 2]);
  });
  it('archived islands keep their slot and still occupy it', () => {
    const rows = [row(DEFAULT_ISLAND_ID, 0, { slot: 0 }), row('old', 1, { slot: 1, archived: true }), row('b', 2)];
    expect(assignMissingSlots(rows).get('b')).toBe(2);
  });
  it('moves the later island when two share a slot, and logs the conflict', () => {
    const log = vi.fn();
    const rows = [row('a', 0, { slot: 2 }), row('b', 1, { slot: 2 })];
    const m = assignMissingSlots(rows, log);
    expect(m.has('a')).toBe(false);
    expect(m.get('b')).toBe(0);
    expect(log).toHaveBeenCalled();
  });
  it('treats out-of-range or fractional slots as missing', () => {
    const m = assignMissingSlots([row('a', 0, { slot: 9 }), row('b', 1, { slot: 1.5 })]);
    expect([m.get('a'), m.get('b')]).toEqual([0, 1]);
  });
});

describe('pickSlotForNew', () => {
  it('takes the first free slot', () => {
    const rows = [row('a', 0, { slot: 0 }), row('b', 1, { slot: 2 })];
    expect(pickSlotForNew(rows)).toEqual({ slot: 1 });
  });
  const full = Array.from({ length: 8 }, (_, i) => row('i' + i, i, { slot: i }));
  it('returns null when all eight slots belong to open islands', () => {
    expect(pickSlotForNew(full)).toBeNull();
  });
  it('reuses the slot of an archived island when the ring is full, and says whose it was', () => {
    const rows = full.map((r) => (r.id === 'i5' ? { ...r, archived: true } : r));
    expect(pickSlotForNew(rows)).toEqual({ slot: 5, evictId: 'i5' });
  });
});

describe('slotForUnarchive', () => {
  it('keeps the island\'s own slot if nobody took it', () => {
    expect(slotForUnarchive([row('a', 0, { slot: 4, archived: true })], 'a')).toBe(4);
  });
  it('takes the first free slot when its own is gone, or null if full', () => {
    expect(slotForUnarchive([row('a', 0, { archived: true }), row('b', 1, { slot: 0 })], 'a')).toBe(1);
    const full = Array.from({ length: 8 }, (_, i) => row('i' + i, i, { slot: i }));
    expect(slotForUnarchive([...full, row('x', 9, { archived: true })], 'x')).toBeNull();
  });
});

describe('resolveImportSlots (backup merge)', () => {
  it('fixes incoming islands without a slot', () => {
    const m = resolveImportSlots([row(DEFAULT_ISLAND_ID, 0, { slot: 0 })], [row('n', 1)]);
    expect(m.get('n')).toBe(1);
  });
  it('an incoming island whose slot collides with a different existing island takes the first free slot', () => {
    const existing = [row(DEFAULT_ISLAND_ID, 0, { slot: 0 }), row('e', 1, { slot: 1 })];
    const m = resolveImportSlots(existing, [row('n', 5, { slot: 1 })]);
    expect(m.get('n')).toBe(2);
  });
  it('an incoming island with a free slot keeps it', () => {
    const m = resolveImportSlots([row(DEFAULT_ISLAND_ID, 0, { slot: 0 })], [row('n', 5, { slot: 6 })]);
    expect(m.get('n')).toBe(6);
  });
  it('the same island arriving again keeps the slot it already has here', () => {
    const m = resolveImportSlots([row('e', 1, { slot: 3 })], [row('e', 1, { slot: 5 })]);
    expect(m.get('e')).toBe(3);
  });
  it('two incoming islands with the same slot do not collide with each other', () => {
    const m = resolveImportSlots([], [row('a', 0, { slot: 4 }), row('b', 1, { slot: 4 })]);
    expect(new Set(m.values()).size).toBe(2);
  });
  it('leaves the slot unset when the ring is full', () => {
    const existing = Array.from({ length: 8 }, (_, i) => row('i' + i, i, { slot: i }));
    expect(resolveImportSlots(existing, [row('n', 9)]).get('n')).toBeUndefined();
  });
  it('apply helper sanity', () => { expect(apply([row('a', 0)], new Map([['a', 3]]))[0].slot).toBe(3); });
});
