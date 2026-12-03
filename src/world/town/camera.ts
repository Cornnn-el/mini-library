import type { CollisionWorld } from './collide';

export const CAMERA_PAD = 0.3;
const PITCH_STEP = 0.05;
const PITCH_MAX = 1.4;

function safeDist(w: CollisionWorld, tx: number, ty: number, tz: number, yaw: number, pitch: number, dist: number) {
  const cp = Math.cos(pitch);
  const t = w.castSegment(
    tx, ty, tz,
    tx + Math.sin(yaw) * cp * dist, ty + Math.sin(pitch) * dist, tz + Math.cos(yaw) * cp * dist,
    CAMERA_PAD,
  );
  return dist * t;
}

/**
 * Orbit camera against the town: pull in when something is in the way (never closer than minDist),
 * and if even minDist is blocked, tilt up until the view is clear.
 */
export function solveCamera(
  w: CollisionWorld, tx: number, ty: number, tz: number,
  yaw: number, pitch: number, dist: number, minDist: number,
  out: { dist: number; pitch: number },
) {
  const lo = Math.min(minDist, dist);
  let d = safeDist(w, tx, ty, tz, yaw, pitch, dist);
  if (d >= lo) { out.dist = Math.min(d, dist); out.pitch = pitch; return out; }
  for (let p = pitch + PITCH_STEP; p <= PITCH_MAX; p += PITCH_STEP) {
    d = safeDist(w, tx, ty, tz, yaw, p, dist);
    if (d >= lo) { out.dist = Math.min(d, dist); out.pitch = p; return out; }
  }
  out.dist = lo; out.pitch = PITCH_MAX;
  return out;
}
