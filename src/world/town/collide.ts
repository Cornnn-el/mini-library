import { SpatialHash } from './hash';
import { distToObb, pointInObb, pushOutCircle, segmentHit, type Obb } from './obb';

export const PLAYER_TOP = 1.8;

/** All walkable-world colliders in one grid. Player is a circle; the camera is a padded sphere. */
export class CollisionWorld {
  private hash: SpatialHash;
  private list: Obb[] = [];
  private scratch: Obb[] = [];
  constructor(cell = 4) { this.hash = new SpatialHash(cell); }

  get count() { return this.list.length; }
  all(): readonly Obb[] { return this.list; }
  add(o: Obb) { this.list.push(o); this.hash.insert(o); }

  /** Push the circle out of everything it overlaps (a few passes settle corners and wedges). */
  resolve(p: { x: number; z: number }, r: number, top = PLAYER_TOP) {
    for (let pass = 0; pass < 3; pass++) {
      const near = this.hash.query(p.x - r, p.z - r, p.x + r, p.z + r, this.scratch);
      let hit = false;
      for (let i = 0; i < near.length; i++) {
        if (near[i].y0 >= top) continue; // arches and eaves above head height do not block
        if (pushOutCircle(near[i], p, r)) hit = true;
      }
      if (!hit) break;
    }
  }

  /** Move by (dx,dz) in sub-steps shorter than the radius so a lag spike cannot tunnel. */
  move(p: { x: number; z: number }, dx: number, dz: number, r: number, top = PLAYER_TOP) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5)));
    const sx = dx / n, sz = dz / n;
    for (let i = 0; i < n; i++) { p.x += sx; p.z += sz; this.resolve(p, r, top); }
  }

  /** Boxes whose bounds touch the rectangle. Result lives in `out`. */
  query(minX: number, minZ: number, maxX: number, maxZ: number, out: Obb[]): Obb[] { return this.hash.query(minX, minZ, maxX, maxZ, out); }

  /** True when a circle of radius r at (x,z) touches any box below `top`. */
  blockedAt(x: number, z: number, r = 0, top = PLAYER_TOP): boolean {
    const near = this.hash.query(x - r, z - r, x + r, z + r, this.scratch);
    for (let i = 0; i < near.length; i++) {
      const o = near[i];
      if (o.y0 >= top) continue;
      if (r === 0 ? pointInObb(o, x, z) : distToObb(o, x, z) < r) return true;
    }
    return false;
  }

  /** Smallest entry fraction (0..1) of the segment against any box grown by pad, or 1 when clear. */
  castSegment(ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad: number): number {
    const near = this.hash.query(
      Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad, this.scratch,
    );
    let best = 1;
    for (let i = 0; i < near.length; i++) {
      const t = segmentHit(near[i], ax, ay, az, bx, by, bz, pad);
      if (t >= 0 && t < best) best = t;
    }
    return best;
  }
}
