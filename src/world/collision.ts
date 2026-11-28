import type { Vector3 } from 'three';
import { BOUNDS, PLAYER_RADIUS } from '../config';
import { COLLIDERS } from './layout';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Circle-vs-AABB push-out plus world bounds. Mutates p, allocates nothing. */
export function resolveCollisions(p: Vector3) {
  p.x = clamp(p.x, BOUNDS.minX, BOUNDS.maxX);
  p.z = clamp(p.z, BOUNDS.minZ, BOUNDS.maxZ);
  for (const c of COLLIDERS) {
    const cx = clamp(p.x, c.x - c.hx, c.x + c.hx);
    const cz = clamp(p.z, c.z - c.hz, c.z + c.hz);
    const dx = p.x - cx, dz = p.z - cz;
    const dd = Math.hypot(dx, dz);
    if (dd >= PLAYER_RADIUS) continue;
    if (dd > 1e-4) {
      p.x += (dx / dd) * (PLAYER_RADIUS - dd);
      p.z += (dz / dd) * (PLAYER_RADIUS - dd);
    } else {
      p.z += PLAYER_RADIUS; // center inside the box: nudge out along z
    }
  }
}
