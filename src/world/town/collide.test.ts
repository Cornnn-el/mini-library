import { describe, expect, it } from 'vitest';
import { CollisionWorld } from './collide';
import { makeObb } from './obb';

const box = (x: number, z: number, w: number, d: number, rotY = 0, h = 4) =>
  makeObb({ cx: 0, cy: h / 2, cz: 0, sx: w, sy: h, sz: d }, { x, y: 0, z, rotY, scale: 1 });

describe('CollisionWorld.move', () => {
  it('slides along an axis-aligned wall instead of sticking', () => {
    const w = new CollisionWorld(4); w.add(box(0, 0, 10, 2)); // wall z -1..1
    const p = { x: -3, z: 2 };
    // walk diagonally into the wall's south face
    for (let i = 0; i < 20; i++) w.move(p, 0.15, -0.15, 0.45);
    expect(p.z).toBeGreaterThanOrEqual(1.45 - 1e-6); // never inside
    expect(p.x).toBeGreaterThan(-3 + 2); // kept sliding east
  });
  it('slides along a rotated wall', () => {
    const w = new CollisionWorld(4); w.add(box(0, 0, 20, 1, Math.PI / 6));
    const p = { x: -2, z: 3 };
    const start = { ...p };
    for (let i = 0; i < 40; i++) w.move(p, 0.1, -0.1, 0.45);
    const d = Math.hypot(p.x - start.x, p.z - start.z);
    expect(d).toBeGreaterThan(2.5); // moved along the wall, not stuck
    // distance from the wall's centre line (rotated 30 degrees) stays at half thickness + radius
    expect(Math.abs(-p.x * Math.sin(Math.PI / 6) + p.z * Math.cos(Math.PI / 6))).toBeGreaterThanOrEqual(0.95 - 1e-6);
  });
  it('does not tunnel through a thin wall at running speed with a long step', () => {
    const w = new CollisionWorld(4); w.add(box(0, 0, 30, 0.2));
    const p = { x: 0, z: 3 };
    w.move(p, 0, -6, 0.45); // one huge frame (lag spike)
    expect(p.z).toBeGreaterThan(0);
  });
  it('wedge between two boxes does not eject the player through the wall', () => {
    const w = new CollisionWorld(4); w.add(box(-3, 0, 4, 6)); w.add(box(3, 0, 4, 6)); // 2 m gap at x -1..1
    const p = { x: 0, z: 5 };
    for (let i = 0; i < 60; i++) w.move(p, 0, -0.1, 0.45);
    expect(Math.abs(p.x)).toBeLessThan(0.6); // passes through the gap
    expect(p.z).toBeLessThan(0);
  });
  it('a gap narrower than the player blocks', () => {
    const w = new CollisionWorld(4); w.add(box(-1.4, 0, 2, 6)); w.add(box(1.4, 0, 2, 6)); // gap 0.8
    const p = { x: 0, z: 5 };
    for (let i = 0; i < 60; i++) w.move(p, 0, -0.1, 0.45);
    expect(p.z).toBeGreaterThan(2.5);
  });
  it('free movement is exact', () => {
    const w = new CollisionWorld(4); w.add(box(50, 50, 2, 2));
    const p = { x: 0, z: 0 };
    w.move(p, 1, -2, 0.45);
    expect(p.x).toBeCloseTo(1, 9);
    expect(p.z).toBeCloseTo(-2, 9);
  });
  it('walks under a raised box (arch) but not past a ground-level one', () => {
    const w = new CollisionWorld(4);
    w.add(makeObb({ cx: 0, cy: 5.2, cz: 0, sx: 2.4, sy: 5.2, sz: 6 }, { x: 0, y: 0, z: 0, rotY: 0, scale: 1 })); // y 2.6..7.8
    const p = { x: 0, z: 5 };
    for (let i = 0; i < 80; i++) w.move(p, 0, -0.1, 0.45);
    expect(p.z).toBeLessThan(-2);
  });
  it('counts colliders', () => { const w = new CollisionWorld(4); w.add(box(0, 0, 1, 1)); w.add(box(5, 5, 1, 1)); expect(w.count).toBe(2); });
});

describe('collider height ranges (terrain)', () => {
  const wall = (y: number) => { const w = new CollisionWorld(4); w.add(makeObb({ cx: 0, cy: 1, cz: 0, sx: 2, sy: 2, sz: 2 }, { x: 0, y, z: 0, rotY: 0, scale: 1 })); return w; };
  it('blocks only when the feet are inside the box range (with the tolerance)', () => {
    const w = wall(4); // box spans y 4..6
    expect(w.blockedAt(0, 0, 0.3, 1.8, 4)).toBe(true); // feet at the bottom
    expect(w.blockedAt(0, 0, 0.3, 1.8, 2.5)).toBe(true); // head reaches 4.3: touches the bottom
    expect(w.blockedAt(0, 0, 0.3, 1.8, 0)).toBe(false); // standing far below: the head (1.8) stays under y0 = 4
    expect(w.blockedAt(0, 0, 0.3, 1.8, 6.2)).toBe(true); // feet just above the top, inside the tolerance
    expect(w.blockedAt(0, 0, 0.3, 1.8, 6.5)).toBe(false); // clearly above the roof
  });
  it('resolve and move honour feetY', () => {
    const w = wall(4);
    const hi = { x: -3, z: 0 }, lo = { x: -3, z: 0 };
    w.move(hi, 6, 0, 0.45, 1.8, 4); w.move(lo, 6, 0, 0.45, 1.8, 0);
    expect(hi.x).toBeLessThan(0); expect(lo.x).toBeCloseTo(3, 6);
  });
  it('feetY 0 keeps the old behaviour', () => {
    const w = wall(0);
    expect(w.blockedAt(0, 0, 0.3)).toBe(true);
    const arch = new CollisionWorld(4); arch.add(makeObb({ cx: 0, cy: 3, cz: 0, sx: 2, sy: 2, sz: 2 }, { x: 0, y: 0, z: 0, rotY: 0, scale: 1 })); // eave from 2 to 4
    expect(arch.blockedAt(0, 0, 0.3)).toBe(false);
  });
});
