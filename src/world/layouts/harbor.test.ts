import { describe, expect, it } from 'vitest';
import { generateTown } from '../town/generate';
import { ASIA_LAYOUT } from './asia';
import { GERMAN_LAYOUT } from './german';

describe('asia quay shoreline', () => {
  const t = generateTown(ASIA_LAYOUT, 1);
  const walls = t.placed.filter((p) => p.kit === 'quay_wall_section');
  it('has quay wall pieces along the waterline, like the German quay', () => {
    const german = generateTown(GERMAN_LAYOUT, 1).placed.filter((p) => p.kit === 'quay_wall_section').length;
    expect(walls.length).toBeGreaterThanOrEqual(german - 2);
  });
  it('leaves the gap for the pier (no wall within 1 m of the pier axis)', () => {
    expect(walls.some((w) => Math.abs(w.z - 12) < 1 && w.x > 46)).toBe(false);
  });
  it('sets every wall on the quay level', () => { for (const w of walls) expect(w.y).toBeCloseTo(0, 1); });
});

import { auditTerrain } from '../terrain/audit';
describe('pier ground rule', () => {
  it('holds for both towns', () => {
    for (const l of [GERMAN_LAYOUT, ASIA_LAYOUT]) expect(auditTerrain(generateTown(l, 1)).errors.filter((e) => e.startsWith('pier ground'))).toEqual([]);
  });
  it('fails when the hill reaches the pier (no flat pier terrace)', () => {
    const bad = { ...ASIA_LAYOUT, terrain: { ...ASIA_LAYOUT.terrain, terraces: (ASIA_LAYOUT.terrain?.terraces ?? []).filter((x) => x.id !== 'pier' && x.id !== 't0'), hills: [{ x: 52, z: 12, h: 2, rx: 8, rz: 8 }] } as NonNullable<typeof ASIA_LAYOUT.terrain> };
    expect(auditTerrain(generateTown(bad, 1)).errors.some((e) => e.startsWith('pier ground'))).toBe(true);
  });
});
