import { describe, expect, it } from 'vitest';
import { SpatialHash } from './hash';
import { makeObb, type Obb } from './obb';

const box = (x: number, z: number, w = 2, d = 2, rotY = 0): Obb => makeObb({ cx: 0, cy: 1, cz: 0, sx: w, sy: 2, sz: d }, { x, y: 0, z, rotY, scale: 1 });

describe('SpatialHash', () => {
  it('returns only boxes near the query rectangle, each once', () => {
    const h = new SpatialHash(4);
    const a = box(0, 0), b = box(30, 0), c = box(0, 30), wide = box(0, 0, 20, 2);
    [a, b, c, wide].forEach((o) => h.insert(o));
    const out: Obb[] = [];
    h.query(-1, -1, 1, 1, out);
    expect(out).toContain(a);
    expect(out).toContain(wide);
    expect(out).not.toContain(b);
    expect(out).not.toContain(c);
    expect(out.filter((o) => o === wide)).toHaveLength(1); // spans many cells, still one entry
  });
  it('finds a rotated box by its true extent', () => {
    const h = new SpatialHash(2);
    const d = box(10, 10, 2, 12, Math.PI / 4);
    h.insert(d);
    const out: Obb[] = [];
    h.query(14, 14, 14.5, 14.5, out);
    expect(out).toContain(d);
  });
  it('clears the output array on every query and is reusable', () => {
    const h = new SpatialHash(4);
    h.insert(box(0, 0));
    const out: Obb[] = [];
    h.query(-1, -1, 1, 1, out);
    h.query(50, 50, 51, 51, out);
    expect(out).toHaveLength(0);
  });
  it('queries negative coordinates', () => {
    const h = new SpatialHash(4);
    const n = box(-20, -33);
    h.insert(n);
    const out: Obb[] = [];
    h.query(-21, -34, -19, -32, out);
    expect(out).toEqual([n]);
  });
});
