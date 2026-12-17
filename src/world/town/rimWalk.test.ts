import { describe, expect, it } from 'vitest';
import { MED_LAYOUT } from '../layouts/med';
import type { TownLayout } from '../layouts/types';
import { generateTown } from './generate';
import { rimViolations } from './rimWalk';
import { validateTown } from './validate';

describe('terrace rim rule', () => {
  it('the Italy town leaves no rim with a drop above 0.6 m open', () => { expect(rimViolations(generateTown(MED_LAYOUT, 1))).toEqual([]); });
  it('the validator runs the rule when the layout asks for it and finds an unwalled lookout', () => {
    const bare: TownLayout = {
      ...MED_LAYOUT, edgeRule: true,
      terrain: { ...MED_LAYOUT.terrain!, terraces: MED_LAYOUT.terrain!.terraces!.map((x) => (x.id === 'lookout' ? { ...x, walls: false } : x)) },
      scatter: MED_LAYOUT.scatter.filter((s) => s.kit !== 'parapet_wall_section'),
    };
    const t = generateTown(bare, 1);
    expect(rimViolations(t).some((e) => e.startsWith('terrace lookout'))).toBe(true);
    expect(validateTown(t).errors.some((e) => e.startsWith('terrace lookout'))).toBe(true);
    expect(validateTown(t, { rim: false }).errors.some((e) => e.startsWith('terrace lookout'))).toBe(false);
  });
});
