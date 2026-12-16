import { describe, expect, it } from 'vitest';
import { ASIA_LAYOUT } from '../layouts/asia';
import { GERMAN_LAYOUT } from '../layouts/german';
import { MED_HOUSES, MED_LAYOUT } from '../layouts/med';
import type { TownLayout } from '../layouts/types';
import { decorViolations, groundViolations, panelViolations } from './decor';
import { generateTown } from './generate';
import { validateTown } from './validate';

const med = generateTown(MED_LAYOUT, 1);

describe('decor overlap pass (opt-in)', () => {
  it('is off for the German and Asia towns', () => {
    for (const l of [GERMAN_LAYOUT, ASIA_LAYOUT]) {
      expect(l.decorOverlap).toBeUndefined();
      expect(l.houses?.groundMode).toBeUndefined();
      expect(l.lineRules?.panelMode).toBeUndefined();
      expect(generateTown(l, 1).decor).toBeUndefined();
    }
  });
  it('the validator fails a layout whose attachables are made to overlap', () => {
    // two balconies and an awning on the same wall spot, the generator's pass switched off
    const bad: TownLayout = { ...MED_LAYOUT, decorOverlap: false, attachRules: [
      { kit: 'balcony_iron_small', chance: 1, x: 0, y: 4.4 }, { kit: 'balcony_iron_wide', chance: 1, x: 0, y: 4.4 }, { kit: 'awning_striped', chance: 1, x: 0, y: 4.4 },
    ] };
    const r = validateTown(generateTown(bad, 1), { decor: true });
    expect(r.errors.filter((e) => e.startsWith('decor overlap')).length).toBeGreaterThan(10);
  });
  it('the same layout with the pass on keeps every attachable clear of the others', () => {
    const good: TownLayout = { ...MED_LAYOUT, attachRules: [
      { kit: 'balcony_iron_small', chance: 1, x: 0, y: 4.4 }, { kit: 'balcony_iron_wide', chance: 1, x: 0, y: 4.4 }, { kit: 'awning_striped', chance: 1, x: 0, y: 4.4 },
    ] };
    const t = generateTown(good, 1);
    expect(decorViolations(t)).toEqual([]);
    expect(Object.values(t.decor!.rejected).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
  });
  it('the Italy town has no overlapping decor and no free prop in a stair opening', () => {
    expect(decorViolations(med)).toEqual([]);
    expect(validateTown(med).errors).toEqual([]);
    expect(med.decor).toBeDefined();
  });
  it('the validator flags a lamp post set in a stair opening', () => {
    const t = generateTown(MED_LAYOUT, 1), st = t.terrain.stairs[0];
    t.placed.push({ id: 99999, kit: 'lamp_post_med', x: st.def.x + st.dx * 1.5, y: 0, z: st.def.z + st.dz * 1.5, rotY: 0, scale: 1, tag: 'lamp', wallVar: 0, roofVar: 0 });
    expect(decorViolations(t).some((e) => e.includes('stair opening'))).toBe(true);
  });
});

describe('bougainvillea panels', () => {
  const panels = med.placed.filter((p) => p.kit === 'bougainvillea_panel');
  it('every placed panel lies on a wall face within 0.05 m, aligned with it', () => {
    expect(panels.length).toBeGreaterThan(3);
    expect(panelViolations(med, 'bougainvillea_panel')).toEqual([]);
  });
  it('the check catches a panel pulled 0.2 m off its wall', () => {
    const t = generateTown(MED_LAYOUT, 1), p = t.placed.find((q) => q.kit === 'bougainvillea_panel')!;
    p.x += Math.sin(p.rotY) * 0.2; p.z += Math.cos(p.rotY) * 0.2;
    expect(panelViolations(t, 'bougainvillea_panel').length).toBe(1);
  });
  it('slopes and cliffs get bushes embedded 0.1 m, never panels', () => {
    const bushes = med.placed.filter((p) => p.tag === 'slope');
    expect(bushes.length).toBeGreaterThan(0);
    for (const b of bushes) {
      expect(['bougainvillea_bush', 'oleander_bush']).toContain(b.kit);
      expect(med.terrain.groundHeight(b.x, b.z) - b.y).toBeGreaterThanOrEqual(0.1 - 1e-6);
    }
  });
});

describe("groundMode 'min-ends'", () => {
  it('no fence or wall piece of the Italy town hangs over a drop', () => { expect(groundViolations(med)).toEqual([]); });
  it('the rule has teeth: without the mode the same town has floating pieces', () => {
    const off = generateTown({ ...MED_LAYOUT, houses: { ...MED_HOUSES, groundMode: undefined } }, 1);
    expect(groundViolations(off).length).toBeGreaterThan(0);
  });
  it('the validator reports a piece lifted off the ground', () => {
    const t = generateTown(MED_LAYOUT, 1), p = t.placed.find((q) => q.kit === 'picket_fence_section')!;
    p.y += 0.6;
    expect(validateTown(t).errors.some((e) => e.includes('picket_fence_section'))).toBe(true);
  });
});
