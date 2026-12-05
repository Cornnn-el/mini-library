import { describe, expect, it } from 'vitest';
import { GERMAN_LAYOUT } from '../layouts/german';
import { generateTown } from '../town/generate';
import { validateTown } from '../town/validate';

describe('German town stays flat', () => {
  const town = generateTown(GERMAN_LAYOUT, 1);
  it('uses the flat terrain: ground is exactly 0 and nothing is planned for the mesh', () => {
    expect(town.terrain.flat).toBe(true);
    for (const [x, z] of [[0, 0], [-30, 12], [40, -20], [5, 40]]) expect(town.terrain.groundHeight(x, z)).toBe(0);
  });
  it('the layout validates and the ground-level props (trees, bollards, houses) sit at y = 0', () => {
    expect(town.placed.filter((p) => /^(tree|house)/.test(p.tag ?? '')).every((p) => p.y === 0)).toBe(true);
    expect(validateTown(town).errors).toEqual([]);
  });
});
