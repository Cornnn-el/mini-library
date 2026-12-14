import { describe, expect, it } from 'vitest';
import { auditTerrain } from '../terrain/audit';
import { generateTown } from '../town/generate';
import { validateTown } from '../town/validate';
import { MED_LAYOUT } from './med';

describe('mediterranean layout', () => {
  const t = generateTown(MED_LAYOUT, 1);
  it('passes the town validator', () => { expect(validateTown(t).errors).toEqual([]); });
  it('passes the terrain audit', () => { expect(auditTerrain(t).errors).toEqual([]); });
});

describe('mediterranean town shape', () => {
  const t = generateTown(MED_LAYOUT, 1);
  it('climbs four kit flights of 10 steps, +1.8 m each, to a library forecourt at y = 7.2', () => {
    expect(t.terrain.stairs).toHaveLength(4);
    for (const s of t.terrain.stairs) { expect(s.def.kit).toBe('med_stairs_m'); expect(s.rise * s.def.steps).toBeCloseTo(1.8, 6); }
    expect(t.placed.filter((p) => p.kit === 'med_stairs_m')).toHaveLength(4);
    const lib = t.placed.find((p) => p.tag === 'library')!;
    expect(lib.kit).toBe('entrance_med'); expect(lib.y).toBeCloseTo(7.2, 6);
    expect(t.terrain.groundHeight(t.door.x, t.door.z)).toBeCloseTo(7.2, 1);
  });
  it('lands the player on the promenade at y = 0 and keeps the pier deck at y = 0', () => {
    expect(t.terrain.groundHeight(t.spawn.x, t.spawn.z)).toBeCloseTo(0, 6);
    expect(t.terrain.groundHeight(51.5, 12)).toBeCloseTo(0, 6);
  });
  it('has 4+ row houses on the promenade, the passage house, church, lookout, three boats', () => {
    expect(t.placed.filter((p) => (p.tag === 'row' || p.tag === 'cap') && p.y === 0).length).toBeGreaterThanOrEqual(4);
    for (const kit of ['house_passage_h', 'church_dome', 'lookout_pergola']) expect(t.placed.some((p) => p.kit === kit), kit).toBe(true);
    expect(t.placed.filter((p) => p.kit.startsWith('gozzo_'))).toHaveLength(3);
  });
  it('places no collider-free low plant with a collider, and every flight center stays clear', () => {
    for (const p of t.placed) if (['agave_cluster', 'grass_tuft'].includes(p.kit)) expect(t.colliders.some((c) => c.placed === p)).toBe(false);
    for (const s of t.terrain.stairs) {
      const mx = s.def.x + (s.dx * s.length) / 2, mz = s.def.z + (s.dz * s.length) / 2;
      expect(t.world.blockedAt(mx, mz, 0.4, undefined, t.terrain.groundHeight(mx, mz))).toBe(false);
    }
  });
  it('draws cliff chunk and sea stack scales inside the ranges the layout gives', () => {
    for (const p of t.placed.filter((q) => q.kit.startsWith('cliff_chunk_') || q.kit === 'sea_stack')) { expect(p.scale).toBeGreaterThanOrEqual(0.4); expect(p.scale).toBeLessThanOrEqual(1.1); }
  });
});
