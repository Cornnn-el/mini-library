import type { Shape } from './spec';

const rad = (d: number) => (d * Math.PI) / 180;

/** Distance from (x, z) to the shape; 0 when inside. */
export function distOutside(s: Shape, x: number, z: number): number {
  if ('rect' in s) {
    const r = s.rect, a = rad(r.rotDeg ?? 0), c = Math.cos(a), sn = Math.sin(a);
    const dx = x - r.x, dz = z - r.z;
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c; // rotY convention of the colliders: local x -> (cos, -sin)
    return Math.hypot(Math.max(0, Math.abs(lx) - r.hx), Math.max(0, Math.abs(lz) - r.hz));
  }
  if ('disc' in s) return Math.max(0, Math.hypot(x - s.disc.x, z - s.disc.z) - s.disc.r);
  const poly = s.poly;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  if (inside) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2));
    best = Math.min(best, Math.hypot(x - ax - ex * u, z - az - ez * u));
  }
  return best;
}

export interface Bounds2 { x0: number; z0: number; x1: number; z1: number }
/** Axis-aligned bounds of a shape, grown by `pad`. */
export function shapeBounds(s: Shape, pad = 0): Bounds2 {
  if ('rect' in s) {
    const r = s.rect, a = rad(r.rotDeg ?? 0), c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
    const ex = r.hx * c + r.hz * sn, ez = r.hx * sn + r.hz * c;
    return { x0: r.x - ex - pad, x1: r.x + ex + pad, z0: r.z - ez - pad, z1: r.z + ez + pad };
  }
  if ('disc' in s) return { x0: s.disc.x - s.disc.r - pad, x1: s.disc.x + s.disc.r + pad, z0: s.disc.z - s.disc.r - pad, z1: s.disc.z + s.disc.r + pad };
  const xs = s.poly.map((p) => p[0]), zs = s.poly.map((p) => p[1]);
  return { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, z0: Math.min(...zs) - pad, z1: Math.max(...zs) + pad };
}
