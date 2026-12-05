import { MAX_SLOPE_DEG, SEA_LEVEL, SHORE_BAND, SLOPE_SPEED, STEP_UP_MAX } from '../../config';
import { PLAYER_TOP, type CollisionWorld } from '../town/collide';
import type { Sample, Terrain } from './spec';

const MAX_SLOPE = Math.tan((MAX_SLOPE_DEG * Math.PI) / 180);
const PROBE = 0.25; // how far around the player the sliding code looks for the blocked side
const probeDirs = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);
const tmp: Sample = { y: 0, kind: 'base', id: '' };

/**
 * Can the player's center stand at (x, z), arriving from ground height fromY?
 * No for water and shore, for slopes steeper than MAX_SLOPE_DEG (stairs excepted), and for a jump above STEP_UP_MAX.
 */
export function blockedAt(t: Terrain, fromY: number, x: number, z: number): boolean {
  if (t.flat) return false;
  const s = t.sample(x, z, tmp);
  if (s.y < SEA_LEVEL + SHORE_BAND) return true;
  if (Math.abs(s.y - fromY) > STEP_UP_MAX) return true;
  if (s.kind !== 'stairs' && t.slope(x, z) > MAX_SLOPE) return true;
  return false;
}

/** One small step: straight when free, otherwise slide along the blocked region, otherwise along one axis, otherwise stay. */
export function stepOnTerrain(t: Terrain, p: { x: number; z: number }, dx: number, dz: number): boolean {
  if (t.flat) { p.x += dx; p.z += dz; return true; }
  const h0 = t.groundHeight(p.x, p.z);
  if (!blockedAt(t, h0, p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; return true; }
  let nx = 0, nz = 0; // sum of the directions that run into the blocked region: its outward normal, reversed
  for (const [cx, cz] of probeDirs) if (blockedAt(t, h0, p.x + cx * PROBE, p.z + cz * PROBE)) { nx += cx; nz += cz; }
  const l = Math.hypot(nx, nz);
  if (l > 1e-6) {
    nx /= l; nz /= l;
    const into = dx * nx + dz * nz;
    if (into > 0) {
      const sx = dx - into * nx, sz = dz - into * nz;
      if (!blockedAt(t, h0, p.x + sx, p.z + sz)) { p.x += sx; p.z += sz; return true; }
    }
  }
  if (dx !== 0 && !blockedAt(t, h0, p.x + dx, p.z)) { p.x += dx; return true; }
  if (dz !== 0 && !blockedAt(t, h0, p.x, p.z + dz)) { p.z += dz; return true; }
  return false;
}

/** Terrain-only movement in sub-steps shorter than the radius, so a lag spike cannot tunnel through a cliff band. */
export function moveTerrain(t: Terrain, p: { x: number; z: number }, dx: number, dz: number, r: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5)));
  for (let i = 0; i < n; i++) stepOnTerrain(t, p, dx / n, dz / n);
}

/**
 * Walking: terrain limits first, then the 2D colliders, whose height ranges are compared with the feet.
 * On flat terrain this is exactly CollisionWorld.move.
 */
export function moveOnGround(w: CollisionWorld, t: Terrain, p: { x: number; z: number }, dx: number, dz: number, r: number, top = PLAYER_TOP) {
  if (t.flat) { w.move(p, dx, dz, r, top, 0); return; }
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5)));
  for (let i = 0; i < n; i++) {
    const bx = p.x, bz = p.z, h0 = t.groundHeight(p.x, p.z);
    stepOnTerrain(t, p, dx / n, dz / n);
    w.resolve(p, r, top, t.groundHeight(p.x, p.z));
    if (blockedAt(t, h0, p.x, p.z)) { p.x = bx; p.z = bz; } // a collider pushed us into a cliff: stay where we were
  }
}

/** Slightly slower uphill and faster downhill: 1 - SLOPE_SPEED * (rise per meter along the move), within +-10 %. */
export function speedFactor(t: Terrain, x: number, z: number, dirX: number, dirZ: number): number {
  if (t.flat) return 1;
  const g = t.gradient(x, z);
  return Math.min(1.1, Math.max(0.9, 1 - SLOPE_SPEED * (g.x * dirX + g.z * dirZ)));
}
