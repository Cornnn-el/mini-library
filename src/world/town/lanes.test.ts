import { describe, expect, it } from 'vitest';
import { buildCurve, nearestOnCurve, pointAt, type PointAt } from './lanes';

const at = (c: ReturnType<typeof buildCurve>, s: number): PointAt => pointAt(c, s, { x: 0, z: 0, tx: 0, tz: 0, nx: 0, nz: 0 });

describe('curves', () => {
  it('a straight path has the expected length, tangent and right-hand normal', () => {
    const c = buildCurve({ points: [[0, 10], [0, 0], [0, -10]] }, 1);
    expect(c.length).toBeCloseTo(20, 1);
    const p = at(c, 10);
    expect(p.x).toBeCloseTo(0, 3); expect(p.z).toBeCloseTo(0, 1);
    expect(p.tx).toBeCloseTo(0, 3); expect(p.tz).toBeCloseTo(-1, 3); // heading north (-z)
    expect(p.nx).toBeCloseTo(1, 3); expect(p.nz).toBeCloseTo(0, 3); // right-hand side is east
  });
  it('passes through every control point (Catmull-Rom)', () => {
    const pts: [number, number][] = [[0, 40], [0, 28], [-3, 16], [0, 8]];
    const c = buildCurve({ points: pts }, 1);
    for (const [x, z] of pts) expect(nearestOnCurve(c, x, z).dist).toBeLessThan(0.1);
  });
  it('arc length parametrisation is even: equal s steps are equal distances apart', () => {
    const c = buildCurve({ points: [[0, 40], [0, 28], [-3, 16], [0, 8]] }, 1);
    const a = { ...at(c, 5) }, b = { ...at(c, 6) }, d = { ...at(c, 20) }, e = { ...at(c, 21) };
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(Math.hypot(d.x - e.x, d.z - e.z), 1);
  });
  it('clamps s to the ends', () => {
    const c = buildCurve({ points: [[0, 0], [10, 0]] }, 1);
    expect(at(c, -5).x).toBeCloseTo(0, 3);
    expect(at(c, 99).x).toBeCloseTo(10, 3);
  });
  it('an arc def samples the circle with the right length', () => {
    const c = buildCurve({ arc: { cx: 0, cz: 0, r: 10, from: 0, to: 180 } }, 1);
    expect(c.length).toBeCloseTo(Math.PI * 10, 0);
    const p = at(c, c.length / 2);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(10, 1);
  });
  it('KIT_SCALE-style scaling scales points and length together', () => {
    const c1 = buildCurve({ points: [[0, 0], [5, 3], [12, -2]] }, 1);
    const c2 = buildCurve({ points: [[0, 0], [5, 3], [12, -2]] }, 2);
    expect(c2.length).toBeCloseTo(c1.length * 2, 1);
    const p1 = at(c1, c1.length / 2), p2 = at(c2, c2.length / 2);
    expect(p2.x).toBeCloseTo(p1.x * 2, 1); expect(p2.z).toBeCloseTo(p1.z * 2, 1);
  });
  it('nearestOnCurve reports the lateral side', () => {
    const c = buildCurve({ points: [[0, 10], [0, -10]] }, 1);
    const r = nearestOnCurve(c, 3, 0), l = nearestOnCurve(c, -3, 0);
    expect(r.lateral).toBeCloseTo(3, 2); expect(l.lateral).toBeCloseTo(-3, 2);
    expect(r.s).toBeCloseTo(10, 1);
  });
});
