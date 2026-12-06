import { describe, expect, it } from 'vitest';
import { STAIR_SHOULDER } from '../../config';
import { buildTerrain } from './heightmodel';

const island: [number, number][] = [[-60, -60], [60, -60], [60, 60], [-60, 60]];
// stairs at x = 0 climbing north (dirDeg 270): u runs along -z, v across x. Ground beside them is a high hillside.
const def = { baseY: 5, stairs: [{ id: 's', x: 0, z: 0, dirDeg: 270, width: 3, steps: 10, y0: 0, y1: 1.8 }] };
const t = buildTerrain(def, { lanes: [], island });

describe('terrain beside stairs: a steep cut, never a bowl', () => {
  const z = -1.75; // middle of the flight, ramp height 0.9
  it('is continuous from the ramp edge out to the hillside', () => {
    let prev = t.groundHeight(1.5, z);
    for (let v = 1.5; v <= 1.5 + STAIR_SHOULDER + 0.5; v += 0.02) {
      const y = t.groundHeight(v, z);
      expect(Math.abs(y - prev)).toBeLessThan(0.2);
      prev = y;
    }
  });
  it('climbs to the hillside within STAIR_SHOULDER', () => {
    expect(t.groundHeight(1.5 + STAIR_SHOULDER + 0.02, z)).toBeCloseTo(5, 1);
    expect(t.groundHeight(1.5 + 0.02, z)).toBeLessThan(1.3);
  });
  it('the face is steeper than 65 degrees everywhere inside the shoulder', () => {
    for (let v = 1.52; v < 1.5 + STAIR_SHOULDER - 0.02; v += 0.05) expect(t.slope(v, z)).toBeGreaterThan(Math.tan((65 * Math.PI) / 180));
  });
  it('is the same on the other side and does not touch the ramp itself', () => {
    expect(t.groundHeight(-(1.5 + STAIR_SHOULDER + 0.02), z)).toBeCloseTo(5, 1);
    expect(t.groundHeight(1.4, z)).toBeCloseTo(0.9, 2);
  });
  it('leaves flat ground flat: no cut where the ground beside the stairs is the same height', () => {
    const f = buildTerrain({ baseY: 0.9, stairs: def.stairs }, { lanes: [], island });
    expect(f.groundHeight(1.8, z)).toBeCloseTo(0.9, 2);
  });
  it('stays out of the flight ends', () => {
    expect(t.groundHeight(1.7, 0.4)).toBeCloseTo(5, 1);
  });
});
