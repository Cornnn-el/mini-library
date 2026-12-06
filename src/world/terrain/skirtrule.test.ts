import { describe, expect, it } from 'vitest';
import { ASIA_LAYOUT } from '../layouts/asia';
import { generateTown } from '../town/generate';
import { auditTerrain } from './audit';

describe('building skirt coverage', () => {
  it('holds for every house of the Asia town', () => {
    const r = auditTerrain(generateTown(ASIA_LAYOUT, 1));
    expect(r.errors.filter((e) => e.startsWith('building skirt'))).toEqual([]);
  });
  it('fails for a house whose sill floats 4 m above the ground', () => {
    const bad = generateTown({ ...ASIA_LAYOUT, specials: [...ASIA_LAYOUT.specials, { kit: 'house_wood_a', x: 36, z: 12, rotDeg: 0, tag: 'bad', y: 4 }] }, 1);
    expect(auditTerrain(bad).errors.some((e) => e.startsWith('building skirt coverage: house_wood_a'))).toBe(true);
  });
});
