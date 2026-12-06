import { describe, expect, it } from 'vitest';
import { auditTerrain } from '../terrain/audit';
import { generateTown } from '../town/generate';
import { validateTown } from '../town/validate';
import { ASIA_LAYOUT } from './asia';

describe('asia layout', () => {
  const t = generateTown(ASIA_LAYOUT, 1);
  it('passes the town validator', () => { expect(validateTown(t).errors).toEqual([]); });
  it('passes the terrain audit', () => { expect(auditTerrain(t).errors).toEqual([]); });
});

describe('asia dressing rules', () => {
  const t = generateTown(ASIA_LAYOUT, 1);
  const poles = t.placed.filter((p) => p.kit === 'utility_pole' && p.tag === 'pole');
  const wires = t.placed.filter((p) => p.kit === 'wire_span_10m');
  it('spans neighbouring poles (about 10 m apart) with wires', () => {
    expect(poles.length).toBeGreaterThanOrEqual(3);
    expect(wires.length).toBeGreaterThanOrEqual(1); // wires skip spans across a flight (the poles differ in height)
    for (const w of wires) expect(10 * (w.stretch ?? 1)).toBeGreaterThan(2), expect(10 * (w.stretch ?? 1)).toBeLessThan(14);
  });
  it('stretches every wire span so its 10 m span ends on the two poles', () => {
    for (const w of wires) {
      const near = poles.filter((p) => Math.hypot(p.x - w.x, p.z - w.z) < 8);
      expect(near.length).toBeGreaterThanOrEqual(2);
      const [a, b] = near.sort((p, q) => Math.hypot(p.x - w.x, p.z - w.z) - Math.hypot(q.x - w.x, q.z - w.z));
      expect(10 * (w.stretch ?? 1)).toBeCloseTo(Math.hypot(b.x - a.x, b.z - a.z) - 1.8, 0);
    }
  });
});
