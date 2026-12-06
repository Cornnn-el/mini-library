import { CAMERA_MAX_RAISE_DEG } from '../../config';
import type { Terrain } from '../terrain/spec';
import { terrainClearDist } from '../terrain/cameraclear';
import type { CollisionWorld } from './collide';

export const CAMERA_PAD = 0.3;
const PITCH_STEP = 0.05;
const PITCH_MAX = 1.4;

/** Clear distance (0..dist) along the orbit ray from the target before it touches a padded box. */
export function safeCameraDist(w: CollisionWorld, tx: number, ty: number, tz: number, yaw: number, pitch: number, dist: number, terrain?: Terrain) {
  const cp = Math.cos(pitch);
  const t = w.castSegment(
    tx, ty, tz,
    tx + Math.sin(yaw) * cp * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * cp * dist,
    CAMERA_PAD,
  );
  let d = dist * t;
  if (terrain && !terrain.flat) d = Math.min(d, terrainClearDist(terrain, tx, ty, tz, yaw, pitch, d)); // never below the ground, never inside a cliff
  return d;
}
const MIN_FALLBACK = 0.35;

/**
 * Orbit camera against the town. When something is in the way: first move closer (never closer than
 * minDist), then tilt up by at most CAMERA_MAX_RAISE_DEG. If it is still blocked, stay at the closest
 * clear point of the best tried tilt instead of going top-down.
 */
export function solveCamera(
  w: CollisionWorld, tx: number, ty: number, tz: number,
  yaw: number, pitch: number, dist: number, minDist: number,
  out: { dist: number; pitch: number },
  terrain?: Terrain,
) {
  const lo = Math.min(minDist, dist);
  let d = safeCameraDist(w, tx, ty, tz, yaw, pitch, dist, terrain);
  if (d >= lo) { out.dist = Math.min(d, dist); out.pitch = pitch; return out; }
  const top = Math.min(PITCH_MAX, pitch + (CAMERA_MAX_RAISE_DEG * Math.PI) / 180);
  let bestD = d, bestP = pitch;
  for (let p = pitch + PITCH_STEP; p <= top + 1e-9; p += PITCH_STEP) {
    const pp = Math.min(p, top);
    d = safeCameraDist(w, tx, ty, tz, yaw, pp, dist, terrain);
    if (d >= lo) { out.dist = Math.min(d, dist); out.pitch = pp; return out; }
    if (d > bestD) { bestD = d; bestP = pp; }
  }
  out.dist = Math.max(MIN_FALLBACK, bestD); out.pitch = bestP;
  return out;
}

/** One frame of smoothing toward the solver's answer: quick when closing in, slow when backing out, always continuous. */
export function stepCamera(s: { dist: number; pitch: number }, goal: { dist: number; pitch: number }, dt: number) {
  const rate = goal.dist < s.dist ? CAM_IN_RATE : CAM_OUT_RATE;
  s.dist += (goal.dist - s.dist) * (1 - Math.exp(-dt * rate));
  s.pitch += (goal.pitch - s.pitch) * (1 - Math.exp(-dt * CAM_PITCH_RATE));
  return s;
}
const CAM_IN_RATE = 10, CAM_OUT_RATE = 4, CAM_PITCH_RATE = 6;

/** Under tree canopies the third-person camera may rise at most MAX_CAMERA_RISE above the player's feet, but never below `floor` (the ground at the camera). */
export function clampCanopyHeight(ty: number, feetY: number, floor: number, rise: number): number {
  return Math.max(floor, Math.min(ty, feetY + rise));
}
