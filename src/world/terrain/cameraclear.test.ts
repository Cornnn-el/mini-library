import { describe, expect, it } from 'vitest';
import { CAMERA_GROUND_CLEAR } from '../../config';
import { CollisionWorld } from '../town/collide';
import { solveCamera } from '../town/camera';
import { buildTerrain, FLAT_TERRAIN } from './heightmodel';
import { terrainClearDist } from './cameraclear';

const camAt = (tx: number, ty: number, tz: number, yaw: number, pitch: number, d: number) => ({
  x: tx + Math.sin(yaw) * Math.cos(pitch) * d, y: ty + Math.sin(pitch) * d, z: tz + Math.cos(yaw) * Math.cos(pitch) * d,
});

describe('terrainClearDist', () => {
  it('flat terrain never shortens the ray', () => {
    expect(terrainClearDist(FLAT_TERRAIN, 0, 1, 0, 0.3, 0.1, 9)).toBe(9);
  });
  it('open ground above the surface keeps the full distance', () => {
    const t = buildTerrain({ baseY: 0, hills: [{ x: 30, z: 0, h: 2, rx: 3 }] }, { lanes: [] });
    expect(terrainClearDist(t, 0, 1, 0, Math.PI, 0.4, 8)).toBe(8); // looks away from the hill
  });
  it('stops short of a hill that rises behind the player, with the clearance kept', () => {
    const t = buildTerrain({ hills: [{ x: 6, z: 0, h: 5, rx: 3 }] }, { lanes: [] });
    const yaw = Math.PI / 2; // camera sits on the +x side
    const d = terrainClearDist(t, 0, 1, 0, yaw, 0.15, 9);
    expect(d).toBeLessThan(9); expect(d).toBeGreaterThan(0);
    const c = camAt(0, 1, 0, yaw, 0.15, d);
    expect(c.y).toBeGreaterThanOrEqual(t.groundHeight(c.x, c.z) + CAMERA_GROUND_CLEAR - 0.03);
  });
  it('a cliff wall behind blocks the ray before it can enter the rock', () => {
    const t = buildTerrain({ terraces: [{ id: 'T', y: 4, shape: { rect: { x: 9, z: 0, hx: 5, hz: 8 } } }] }, { lanes: [] }); // terrace face at x = 4
    const d = terrainClearDist(t, 0, 1, 0, Math.PI / 2, 0.3, 9);
    expect(d).toBeLessThan(4.5);
    const c = camAt(0, 1, 0, Math.PI / 2, 0.3, d);
    expect(c.y).toBeGreaterThanOrEqual(t.groundHeight(c.x, c.z) + CAMERA_GROUND_CLEAR - 0.03);
  });
  it('a ray steeply above everything is accepted without sampling (quick reject)', () => {
    const t = buildTerrain({ baseY: 1 }, { lanes: [] });
    expect(terrainClearDist(t, 0, 50, 0, 0, 0.9, 20)).toBe(20);
  });
});

describe('solveCamera with terrain', () => {
  it('tilts up to get over a rise behind the player, as it does for walls', () => {
    const t = buildTerrain({ hills: [{ x: 7, z: 0, h: 3.5, rx: 4 }] }, { lanes: [] });
    const w = new CollisionWorld(4), out = { dist: 0, pitch: 0 };
    solveCamera(w, 0, 1, 0, Math.PI / 2, 0.2, 7, 2.2, out, t);
    const c = camAt(0, 1, 0, Math.PI / 2, out.pitch, out.dist);
    expect(c.y).toBeGreaterThanOrEqual(t.groundHeight(c.x, c.z) + CAMERA_GROUND_CLEAR - 0.03);
    expect(out.pitch).toBeGreaterThanOrEqual(0.2);
  });
  it('without terrain nothing changes', () => {
    const w = new CollisionWorld(4), a = { dist: 0, pitch: 0 }, b = { dist: 0, pitch: 0 };
    solveCamera(w, 0, 1, 0, 1, 0.4, 7, 2.2, a); solveCamera(w, 0, 1, 0, 1, 0.4, 7, 2.2, b, FLAT_TERRAIN);
    expect(a).toEqual(b); expect(a).toEqual({ dist: 7, pitch: 0.4 });
  });
});
