import { describe, expect, it } from 'vitest';
import { distToObb, makeObb, obbsOverlap, pointInObb, pushOutCircle, segmentHit } from './obb';

const box = (x: number, z: number, w: number, d: number, rotY = 0, h = 4) =>
  makeObb({ cx: 0, cy: h / 2, cz: 0, sx: w, sy: h, sz: d }, { x, y: 0, z, rotY, scale: 1 });

describe('makeObb', () => {
  it('applies position, rotation and scale to a local collider', () => {
    const o = makeObb({ cx: 1, cy: 2, cz: 0, sx: 2, sy: 4, sz: 6 }, { x: 10, y: 0, z: 20, rotY: Math.PI / 2, scale: 2 });
    // local x axis turns to world -z when rotY = +90 degrees (three.js convention): center (1,0) -> (0,-1) * 2
    expect(o.cx).toBeCloseTo(10, 6);
    expect(o.cz).toBeCloseTo(18, 6);
    expect(o.hx).toBeCloseTo(2, 6); // 2 * 2 / 2
    expect(o.hz).toBeCloseTo(6, 6);
    expect(o.y0).toBeCloseTo(0, 6);
    expect(o.y1).toBeCloseTo(8, 6);
  });
  it('rotated front faces +Z of the local frame', () => {
    // a box with local +Z face at z=3, rotated 90 degrees: that face now looks to world +X
    const o = box(0, 0, 7, 6, Math.PI / 2);
    expect(pointInObb(o, 2.9, 0)).toBe(true);
    expect(pointInObb(o, 3.1, 0)).toBe(false);
    expect(pointInObb(o, 0, 3.1)).toBe(true); // half of the 7 m width is now along z
  });
});

describe('pushOutCircle', () => {
  it('pushes out of an axis-aligned face along the normal', () => {
    const o = box(0, 0, 4, 4);
    const p = { x: 2.2, z: 0.5 };
    expect(pushOutCircle(o, p, 0.45)).toBe(true);
    expect(p.x).toBeCloseTo(2.45, 6);
    expect(p.z).toBeCloseTo(0.5, 6);
  });
  it('does nothing when clear', () => {
    const p = { x: 3, z: 0 };
    expect(pushOutCircle(box(0, 0, 4, 4), p, 0.45)).toBe(false);
    expect(p).toEqual({ x: 3, z: 0 });
  });
  it('rounds a corner by pushing along the corner direction', () => {
    const p = { x: 2.1, z: 2.1 };
    pushOutCircle(box(0, 0, 4, 4), p, 0.45);
    expect(Math.hypot(p.x - 2, p.z - 2)).toBeCloseTo(0.45, 6);
  });
  it('works on a rotated box (45 degrees)', () => {
    const o = box(0, 0, 4, 4, Math.PI / 4);
    const p = { x: 0, z: 2.828 + 0.1 }; // just beyond the diamond tip at z = 2*sqrt(2)
    pushOutCircle(o, p, 0.45);
    expect(distToObb(o, p.x, p.z)).toBeGreaterThanOrEqual(0.45 - 1e-6);
  });
  it('a centre inside the box is pushed out through the nearest face', () => {
    const p = { x: 1.8, z: 0 };
    pushOutCircle(box(0, 0, 4, 4), p, 0.45);
    expect(p.x).toBeCloseTo(2.45, 6);
  });
});

describe('overlap and distance', () => {
  it('detects overlapping, touching and separated boxes (with rotation)', () => {
    expect(obbsOverlap(box(0, 0, 4, 4), box(3, 0, 4, 4))).toBe(true);
    expect(obbsOverlap(box(0, 0, 4, 4), box(4, 0, 4, 4))).toBe(false); // flush sides touch, not overlap
    expect(obbsOverlap(box(0, 0, 4, 4), box(5, 0, 4, 4))).toBe(false);
    expect(obbsOverlap(box(0, 0, 4, 4), box(2.9, 2.9, 4, 4, Math.PI / 4))).toBe(true);
    expect(obbsOverlap(box(0, 0, 4, 4), box(4.4, 4.4, 2, 2, Math.PI / 4))).toBe(false);
  });
  it('distToObb is zero inside and euclidean outside', () => {
    const o = box(0, 0, 4, 4);
    expect(distToObb(o, 0, 0)).toBe(0);
    expect(distToObb(o, 5, 0)).toBeCloseTo(3, 6);
    expect(distToObb(o, 5, 6)).toBeCloseTo(5, 6);
  });
});

describe('segmentHit (3D, padded)', () => {
  const o = box(0, 0, 4, 4, 0, 4); // y 0..4
  it('returns the entry fraction of a segment that crosses the box', () => {
    expect(segmentHit(o, -10, 1, 0, 10, 1, 0, 0)).toBeCloseTo(0.4, 6);
  });
  it('passes over a low box and hits with padding', () => {
    const low = box(0, 0, 4, 4, 0, 1);
    expect(segmentHit(low, -10, 2, 0, 10, 2, 0, 0)).toBe(-1);
    expect(segmentHit(low, -10, 1.2, 0, 10, 1.2, 0, 0.3)).toBeGreaterThan(0);
  });
  it('a start inside is a hit at 0 and a miss is -1', () => {
    expect(segmentHit(o, 0, 1, 0, 10, 1, 0, 0)).toBe(0);
    expect(segmentHit(o, -10, 1, 9, 10, 1, 9, 0)).toBe(-1);
  });
  it('handles a rotated box', () => {
    const r = box(0, 0, 2, 20, Math.PI / 2, 4); // long along world x after rotation
    expect(segmentHit(r, 0, 1, -10, 0, 1, 10, 0)).toBeCloseTo(0.5 - 1 / 20, 6);
  });
});
