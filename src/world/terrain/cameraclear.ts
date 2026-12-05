import { CAMERA_GROUND_CLEAR } from '../../config';
import type { Terrain } from './spec';

const STEP = 0.2; // finer than the cliff band (0.3 m), so a thin wall cannot be stepped over
const REFINE = 6;

/**
 * March the orbit ray from the target toward the camera and return the longest distance (0..dist) at which the camera
 * is still `clear` above the ground. On flat terrain, or when the whole ray is far above the highest ground, it is `dist`.
 */
export function terrainClearDist(
  t: Terrain, tx: number, ty: number, tz: number, yaw: number, pitch: number, dist: number, clear = CAMERA_GROUND_CLEAR,
): number {
  if (t.flat) return dist;
  const cp = Math.cos(pitch), sp = Math.sin(pitch), dx = Math.sin(yaw) * cp, dz = Math.cos(yaw) * cp;
  const lowest = Math.min(ty, ty + sp * dist);
  if (lowest > t.maxY + clear) return dist;
  const ok = (d: number) => ty + sp * d >= t.groundHeight(tx + dx * d, tz + dz * d) + clear;
  let good = 0;
  for (let d = STEP; d < dist + STEP; d += STEP) {
    const dd = Math.min(d, dist);
    if (ok(dd)) { good = dd; if (dd >= dist) return dist; continue; }
    let lo = good, hi = dd; // refine the first blocked interval
    for (let i = 0; i < REFINE; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
    return lo;
  }
  return good;
}
