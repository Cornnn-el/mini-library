import { describe, expect, it } from 'vitest';
import { CollisionWorld } from './collide';
import { solveCamera } from './camera';
import { makeObb, pointInObb } from './obb';

const box = (x: number, z: number, w: number, d: number, h: number) =>
  makeObb({ cx: 0, cy: h / 2, cz: 0, sx: w, sy: h, sz: d }, { x, y: 0, z, rotY: 0, scale: 1 });
const out = { dist: 0, pitch: 0 };
const camPos = (tx: number, ty: number, tz: number, yaw: number, pitch: number, dist: number) =>
  [tx + Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * Math.cos(pitch) * dist];

describe('solveCamera', () => {
  it('keeps the wanted distance in open space', () => {
    const w = new CollisionWorld(4);
    solveCamera(w, 0, 1.5, 0, 0, 0.3, 6, 2.2, out);
    expect(out.dist).toBeCloseTo(6, 6); expect(out.pitch).toBeCloseTo(0.3, 6);
  });
  it('pulls closer when a wall sits behind the player', () => {
    const w = new CollisionWorld(4); w.add(box(0, 4, 10, 1, 8)); // wall at z 3.5..4.5, camera wants z ≈ +6
    solveCamera(w, 0, 1.5, 0, 0, 0.2, 6, 2.2, out);
    expect(out.dist).toBeLessThan(3.6);
    expect(out.dist).toBeGreaterThanOrEqual(2.2);
    const [x, y, z] = camPos(0, 1.5, 0, 0, out.pitch, out.dist);
    expect(pointInObb(w_first(w), x, z) && y < 8).toBe(false);
  });
  it('raises pitch when even the minimum distance is blocked', () => {
    const w = new CollisionWorld(4); w.add(box(0, 1.8, 10, 1, 6)); // wall hugging right behind the player
    solveCamera(w, 0, 1.5, 0, 0, 0.2, 6, 2.2, out);
    expect(out.pitch).toBeGreaterThan(0.2);
  });
  it('a low box does not block a high camera', () => {
    const w = new CollisionWorld(4); w.add(box(0, 3, 4, 1, 1));
    solveCamera(w, 0, 1.5, 0, 0, 1.1, 6, 2.2, out);
    expect(out.dist).toBeCloseTo(6, 6);
  });
});
function w_first(w: CollisionWorld) { return w.all()[0]; }

import { CAMERA_MAX_RAISE_DEG } from '../../config';
import { safeCameraDist, stepCamera } from './camera';

describe('third-person correction limits', () => {
  const cap = (CAMERA_MAX_RAISE_DEG * Math.PI) / 180;
  it('never raises the pitch more than the cap, even when walled in', () => {
    const w = new CollisionWorld(4); w.add(box(0, 1.8, 10, 1, 40));
    for (const p0 of [0.1, 0.42, 0.9]) {
      solveCamera(w, 0, 1.5, 0, 0, p0, 7, 2.2, out);
      expect(out.pitch).toBeLessThanOrEqual(p0 + cap + 1e-9);
      expect(out.pitch).toBeLessThanOrEqual(1.4 + 1e-9);
    }
  });
  it('when still blocked it stays at the closest clear point, not top-down, and never inside the wall', () => {
    const w = new CollisionWorld(4); w.add(box(0, 1.2, 10, 1, 40)); // tall wall right behind the player
    solveCamera(w, 0, 1.5, 0, 0, 0.42, 7, 2.2, out);
    expect(out.pitch).toBeLessThan(0.42 + cap + 1e-9);
    const [x, y, z] = camPos(0, 1.5, 0, 0, out.pitch, out.dist);
    expect(pointInObb(w.all()[0], x, z) && y < 40).toBe(false);
    expect(out.dist).toBeGreaterThan(0.3);
  });
  it('safeCameraDist is the clear distance along a given ray', () => {
    const w = new CollisionWorld(4); w.add(box(0, 4, 10, 1, 8));
    expect(safeCameraDist(w, 0, 1.5, 0, 0, 0.2, 6)).toBeLessThan(3.6);
    expect(safeCameraDist(new CollisionWorld(4), 0, 1.5, 0, 0, 0.2, 6)).toBe(6);
  });
  it('stepCamera moves smoothly toward the goal: bounded change per frame, no overshoot, converges', () => {
    const s = { dist: 7, pitch: 0.4 };
    let prevP = s.pitch;
    for (let i = 0; i < 240; i++) {
      stepCamera(s, { dist: 3, pitch: 1.2 }, 1 / 60);
      expect(s.pitch - prevP).toBeLessThan(0.1); // under 6 degrees a frame even for a 46 degree jump
      expect(s.pitch).toBeLessThanOrEqual(1.2 + 1e-9);
      expect(s.dist).toBeGreaterThanOrEqual(3 - 1e-9);
      prevP = s.pitch;
    }
    expect(s.pitch).toBeCloseTo(1.2, 2); expect(s.dist).toBeCloseTo(3, 2);
  });
  it('stepCamera eases back out slower than it comes in', () => {
    const a = { dist: 7, pitch: 0.4 }, b = { dist: 3, pitch: 0.4 };
    stepCamera(a, { dist: 3, pitch: 0.4 }, 0.05); stepCamera(b, { dist: 7, pitch: 0.4 }, 0.05);
    expect(7 - a.dist).toBeGreaterThan(b.dist - 3);
  });
});

import { clampCanopyHeight } from './camera';
import { MAX_CAMERA_RISE } from '../../config';
describe('clampCanopyHeight', () => {
  it('limits the rise above the feet, but never goes under the ground', () => {
    expect(MAX_CAMERA_RISE).toBe(4.5);
    expect(clampCanopyHeight(9, 2, 1, MAX_CAMERA_RISE)).toBeCloseTo(6.5);
    expect(clampCanopyHeight(3, 2, 1, MAX_CAMERA_RISE)).toBe(3);
    expect(clampCanopyHeight(3, 2, 5, MAX_CAMERA_RISE)).toBe(5);
  });
});
