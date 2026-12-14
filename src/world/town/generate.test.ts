import { describe, expect, it } from 'vitest';
import { GERMAN_LAYOUT } from '../layouts/german';
import type { TownLayout } from '../layouts/types';
import { generateTown } from './generate';
import { validateTown } from './validate';
import { KIT } from './kitMeta';
import { obbsOverlap } from './obb';

const straight = (over: Partial<TownLayout> = {}): TownLayout => ({
  ...GERMAN_LAYOUT,
  specials: [], scatter: [], reserve: [], walkable: [], mustReach: [],
  island: [[-60, -60], [60, -60], [60, 60], [-60, 60]],
  plaza: { id: 'plaza', x: 0, z: 90, r: 1 }, forecourts: [],
  lanes: [{ id: 'main', points: [[0, 30], [0, -30]], width: 4.4 }],
  doorRules: [], attachRules: [],
  ...over,
});

describe('row placement', () => {
  it('chains row houses on a straight lane edge to edge, front face at half the lane width', () => {
    const t = generateTown(straight());
    const rows = t.placed.filter((p) => p.tag === 'row' && p.x > 0); // east side
    expect(rows.length).toBeGreaterThan(5);
    rows.sort((a, b) => a.z - b.z);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      const w = (KIT[a.kit].fp[0] + KIT[b.kit].fp[0]) / 2;
      expect(Math.abs(b.z - a.z)).toBeGreaterThanOrEqual(w - 1e-6); // never overlapping
      expect(Math.abs(b.z - a.z)).toBeLessThan(w + 0.3); // and touching
    }
    for (const r of t.colliders.filter((c) => c.placed.tag === 'row' && c.placed.x > 0)) expect(r.obb.minX).toBeGreaterThanOrEqual(2.2 - 0.06);
  });
  it('faces every row house at the lane', () => {
    const t = generateTown(straight());
    for (const p of t.placed.filter((q) => q.tag === 'row')) {
      const fx = Math.sin(p.rotY);
      expect(Math.sign(fx)).toBe(p.x > 0 ? -1 : 1);
    }
  });
  it('never puts the same house next to itself and shows several variants', () => {
    const t = generateTown(straight());
    const rows = t.placed.filter((p) => p.tag === 'row' && p.x > 0).sort((a, b) => a.z - b.z);
    for (let i = 1; i < rows.length; i++) expect(rows[i].kit.replace('_row', '')).not.toBe(rows[i - 1].kit.replace('_row', ''));
    expect(new Set(rows.map((r) => r.kit)).size).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < rows.length; i++) expect(rows[i].wallVar).not.toBe(rows[i - 1].wallVar);
  });
  it('uses a detached house at each end of a run', () => {
    const t = generateTown(straight());
    const rows = t.placed.filter((p) => (p.tag === 'row' || p.tag === 'cap') && p.x > 0).sort((a, b) => a.z - b.z);
    expect(rows[0].tag).toBe('cap');
    expect(rows[rows.length - 1].tag).toBe('cap');
  });
  it('follows a curved lane without overlapping buildings and keeps the lane open', () => {
    const t = generateTown(straight({ lanes: [{ id: 'bend', points: [[0, 30], [0, 10], [10, -5], [25, -10]], width: 4.4 }] }));
    const b = t.colliders.filter((c) => c.placed.tag === 'row' || c.placed.tag === 'cap');
    expect(b.length).toBeGreaterThan(6);
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) expect(obbsOverlap(b[i].obb, b[j].obb)).toBe(false);
    expect(validateTown(t).errors.filter((e) => e.startsWith('lane'))).toEqual([]);
  });
  it('is deterministic per seed and different across seeds', () => {
    const a = generateTown(straight()), b = generateTown(straight()), c = generateTown(straight({ seed: 5 }));
    expect(a.placed.map((p) => p.kit)).toEqual(b.placed.map((p) => p.kit));
    expect(a.placed.map((p) => p.kit)).not.toEqual(c.placed.map((p) => p.kit));
  });
  it('KIT_SCALE scales positions and colliders together', () => {
    const a = generateTown(straight(), 1), b = generateTown(straight(), 2);
    expect(b.placed.length).toBe(a.placed.length);
    expect(b.placed[3].x).toBeCloseTo(a.placed[3].x * 2, 6);
    expect(b.placed[3].z).toBeCloseTo(a.placed[3].z * 2, 6);
    expect(b.colliders[3].obb.hx).toBeCloseTo(a.colliders[3].obb.hx * 2, 6);
  });
});

describe('german layout', () => {
  const town = generateTown(GERMAN_LAYOUT);
  const report = validateTown(town);
  it('passes the validator with no errors', () => expect(report.errors).toEqual([]));
  it('derives the library door marker and exit from the entrance building', () => {
    expect(town.door.x).toBeCloseTo(7, 3);
    expect(town.door.z).toBeCloseTo(-42, 3);
    expect(town.exit.z).toBeGreaterThan(town.door.z + 1.5);
  });
  it('has the spawn at the south end of the entrance lane', () => {
    expect(town.spawn.z).toBeCloseTo(40, 3);
  });
  it('builds plenty of colliders and mixes in props and attachables', () => {
    expect(town.colliders.length).toBeGreaterThan(150);
    expect(town.placed.some((p) => p.kit === 'lamp_post_plain')).toBe(true);
    expect(town.placed.some((p) => p.kit === 'window_flower_box')).toBe(true);
    expect(town.placed.some((p) => p.kit === 'vine_panel')).toBe(true);
  });
});

describe('validator', () => {
  it('fails a layout whose lane is too narrow to walk', () => {
    const t = generateTown(straight({ lanes: [{ id: 'main', points: [[0, 30], [0, -30]], width: 2.0 }] }));
    expect(validateTown(t).errors.some((e) => e.startsWith('lane main clear width'))).toBe(true);
  });
  it('fails when two buildings overlap', () => {
    const t = generateTown(straight({
      specials: [
        { kit: 'house_fachwerk_a', x: 20, z: 0, rotDeg: 0 }, { kit: 'house_fachwerk_b', x: 22, z: 1, rotDeg: 0 },
      ]
    }));
    expect(validateTown(t).errors.some((e) => e.startsWith('overlap'))).toBe(true);
  });
  it('fails when a target cannot be reached (walled in)', () => {
    const gs = [-3.3, -1.1, 1.1, 3.3];
    const ring = [
      ...gs.map((x) => ({ kit: 'stone_wall_section', x, z: -24, rotDeg: 0 })),
      ...gs.map((x) => ({ kit: 'stone_wall_section', x, z: -16, rotDeg: 0 })),
      ...gs.map((z) => ({ kit: 'stone_wall_section', x: -4.3, z: z - 20, rotDeg: 90 })),
      ...gs.map((z) => ({ kit: 'stone_wall_section', x: 4.3, z: z - 20, rotDeg: 90 })),
    ];
    const t = generateTown(straight({ specials: ring, mustReach: [{ id: 'far', x: 0, z: -20 }] }));
    expect(validateTown(t).errors.some((e) => e.includes('unreachable far'))).toBe(true);
  });
  it('fails when the player can walk off the island (open boundary)', () => {
    const t = generateTown(straight({ spawn: { x: 0, z: 28 }, island: [[-8, -40], [8, -40], [8, 36], [-8, 36]] }));
    // narrow island, lane at x=0 and houses far outside: boundary pieces cover it, so punch a reserved hole
    const hole = generateTown(straight({ spawn: { x: 0, z: 28 }, island: [[-8, -40], [8, -40], [8, 36], [-8, 36]], reserve: [{ x: 0, z: -40, hx: 2, hz: 1 }] }));
    expect(validateTown(hole).errors.some((e) => e.startsWith('leak'))).toBe(true);
    expect(validateTown(t).errors.some((e) => e.startsWith('leak'))).toBe(false);
  });
});

describe('seeded rock scale range', () => {
  const rocks = (range?: [number, number]) => generateTown(straight({
    scatter: [-20, -10, 10, 20].map((z) => ({ kit: 'rock_a', x: 14 + (z % 3), z, rotDeg: 0, ...(range ? { scale: range } : {}) })),
  })).placed.filter((p) => p.kit === 'rock_a' && p.tag === 'scatter');
  it('draws each scaled piece from the range, the same way on every run', () => {
    const a = rocks([0.4, 1]), b = rocks([0.4, 1]);
    expect(a).toHaveLength(4);
    for (const p of a) { expect(p.scale).toBeGreaterThanOrEqual(0.4); expect(p.scale).toBeLessThanOrEqual(1); }
    expect(a.map((p) => p.scale)).toEqual(b.map((p) => p.scale));
    expect(new Set(a.map((p) => p.scale)).size).toBeGreaterThan(1);
  });
  it('scales the colliders with the piece, and leaves unscaled kits at the town scale', () => {
    const t = generateTown(straight({ scatter: [{ kit: 'rock_a', x: 14, z: 0, rotDeg: 0, scale: [0.5, 0.5] }] }));
    const p = t.placed.find((q) => q.kit === 'rock_a' && q.tag === 'scatter')!, c = t.colliders.find((q) => q.placed === p)!;
    expect(p.scale).toBeCloseTo(0.5, 6);
    expect(c.obb.hx).toBeCloseTo((KIT.rock_a.cols[0][3] * 0.5) / 2, 6);
    expect(rocks().every((q) => q.scale === 1)).toBe(true);
  });
});
