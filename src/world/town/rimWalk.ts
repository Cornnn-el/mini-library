import { distOutside, shapeBounds } from '../terrain/shapes';
import type { Town } from './generate';
import { wallishKits } from './decor';
import { distToObb } from './obb';

/** Largest drop (m) a terrace rim may leave without a wall, a cliff or a slope. */
export const RIM_DROP = 0.6;
/** How close (m) a wall or cliff collider must come to a rim point to close it (gaps up to twice that between two pieces pass, a stair's own side wall and a fence post fill them), and how far its top may sit below the terrace. */
const REACH = 0.75, TOP_TOL = 0.3;

/**
 * Walk the rim of every terrace that has no slope edge in steps of 0.25 m. Where the ground just outside lies more than `drop`
 * below the terrace, a wall, fence or cliff piece (or the side of a flight) has to stand within REACH of the rim point with its top at the terrace level, otherwise the drop is open.
 * Stairs, lanes and a linked terrace of the same height are meant exits and are skipped, like in the terrain audit.
 */
export function rimViolations(t: Town, drop = RIM_DROP): string[] {
  const g = t.terrain, out: string[] = [];
  const wallish = wallishKits(t);
  const closers = t.colliders.filter((c) => wallish.has(c.placed.kit) || c.placed.tag === 'wall' || c.placed.tag === 'stairs' || c.placed.kit.startsWith('cliff_chunk') || c.placed.kit.startsWith('terrace_wall'));
  for (const tr of g.terraces) {
    if (tr.def.edge === 'slope') continue;
    const sb = shapeBounds(tr.def.shape, 1.2), shape = tr.def.shape;
    let bad: string | null = null;
    for (let x = sb.x0; x <= sb.x1 && !bad; x += 0.25) for (let z = sb.z0; z <= sb.z1 && !bad; z += 0.25) {
      const d = distOutside(shape, x, z);
      if (d < 0 || d > 0.25) continue; // the ring on the rim
      let gx = distOutside(shape, x + 0.1, z) - distOutside(shape, x - 0.1, z), gz = distOutside(shape, x, z + 0.1) - distOutside(shape, x, z - 0.1);
      const l = Math.hypot(gx, gz); if (l < 1e-6) continue; gx /= l; gz /= l;
      const ox = x + gx * 1.2, oz = z + gz * 1.2;
      if (g.groundHeight(ox, oz) > tr.def.y - drop) continue; // no real drop here
      if (g.terraces.some((o) => o !== tr && Math.abs(o.def.y - tr.def.y) < 0.05 && distOutside(o.def.shape, ox, oz) < 1.2)) continue;
      if ([-0.9, 0, 0.9].some((a) => [0, 0.6, 1.2].some((b) => g.onStairs(x + gz * a + gx * b, z - gx * a + gz * b) || g.kind(x + gz * a + gx * b, z - gx * a + gz * b) === 'lane'))) continue;
      if (closers.some((c) => c.obb.y1 >= tr.def.y - TOP_TOL && distToObb(c.obb, x, z) <= REACH)) continue;
      bad = `(${x.toFixed(2)}, ${z.toFixed(2)}), ground ${g.groundHeight(ox, oz).toFixed(2)} outside vs ${tr.def.y.toFixed(2)}`;
    }
    if (bad) out.push(`terrace ${tr.def.id}: rim open at ${bad}; close drops above ${drop} m with a wall, a cliff or a slope`);
  }
  return out;
}
