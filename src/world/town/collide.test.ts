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
