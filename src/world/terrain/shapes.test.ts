import { describe, expect, it } from 'vitest';
import { distOutside } from './shapes';

describe('distOutside', () => {
  it('rect: 0 inside, euclidean outside (also rotated)', () => {
    const r = { rect: { x: 10, z: 0, hx: 2, hz: 1 } };
    expect(distOutside(r, 10, 0)).toBe(0); expect(distOutside(r, 12, 0)).toBe(0);
    expect(distOutside(r, 15, 0)).toBeCloseTo(3, 9); expect(distOutside(r, 14, 4)).toBeCloseTo(Math.hypot(2, 3), 9);
    const turned = { rect: { x: 0, z: 0, hx: 2, hz: 1, rotDeg: 90 } }; // long side now along z
    expect(distOutside(turned, 0, 1.9)).toBe(0); expect(distOutside(turned, 1.5, 0)).toBeCloseTo(0.5, 9);
  });
  it('disc', () => {
    const d = { disc: { x: 1, z: 1, r: 3 } };
    expect(distOutside(d, 2, 2)).toBe(0); expect(distOutside(d, 6, 1)).toBeCloseTo(2, 9);
  });
  it('poly: 0 inside, distance to the nearest edge outside', () => {
    const p = { poly: [[0, 0], [4, 0], [4, 4], [0, 4]] as [number, number][] };
    expect(distOutside(p, 2, 2)).toBe(0); expect(distOutside(p, 7, 2)).toBeCloseTo(3, 9); expect(distOutside(p, 5, 5)).toBeCloseTo(Math.SQRT2, 9);
  });
});
