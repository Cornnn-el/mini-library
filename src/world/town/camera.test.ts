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
