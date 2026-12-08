import { MAX_SLOPE_DEG, PLAYER_RADIUS, SEA_LEVEL, SHORE_BAND, STEP_UP_MAX } from '../../config';
import { PLAYER_TOP } from '../town/collide';
import { insideIsland, type Town } from '../town/generate';
import { KIT } from '../town/kitMeta';
import { KIT_SETS } from '../town/kitSets';
import { distOutside, shapeBounds } from './shapes';
import { skirtCovers } from './skirt';

/** Top of the pier deck and the allowed difference to the ground under it. */
export const PIER_DECK_TOP = 0;
export const PIER_TOL = 0.05;
import { moveOnGround } from './walk';
import type { Terrain } from './spec';

export interface TerrainReport { errors: string[]; warnings: string[]; stats: { reached: number; cells: number; openEdges: number } }

const MAX_SLOPE = Math.tan((MAX_SLOPE_DEG * Math.PI) / 180);
const CELL = 0.5;

/** Terrain checks for the layout validator (towns with a flat terrain are not audited: nothing to check). */
export function auditTerrain(t: Town): TerrainReport {
  const errors: string[] = [], warnings: string[] = [];
  const g = t.terrain;
  const stats = { reached: 0, cells: 0, openEdges: 0 };
  if (g.flat) return { errors, warnings, stats };

  // 1. stairs: the height they climb equals steps x rise per step
  for (const s of g.stairs) {
    const climb = s.def.y1 - s.def.y0, want = s.def.steps * s.rise;
    if (Math.abs(climb - want) > 0.02) errors.push(`stairs ${s.def.id}: rise ${climb.toFixed(2)} m but ${s.def.steps} steps x ${s.rise} m = ${want.toFixed(2)} m`);
  }

  // 2. flood fill from the start over cells the player can stand on (water, slope, step-up and 2D colliders at the right height)
  const b = g.bounds, x0 = b.x0 - 4, z0 = b.z0 - 4, W = Math.ceil((b.x1 + 4 - x0) / CELL), H = Math.ceil((b.z1 + 4 - z0) / CELL);
  stats.cells = W * H;
  const cx = (i: number) => x0 + (i + 0.5) * CELL, cz = (j: number) => z0 + (j + 0.5) * CELL;
  const ys = new Float32Array(W * H), state = new Int8Array(W * H); // state: 0 unknown, 1 standable, -1 not
  const standable = (i: number, j: number): boolean => {
    const n = j * W + i;
    if (state[n]) return state[n] > 0;
    const x = cx(i), z = cz(j), s = g.sample(x, z);
    ys[n] = s.y;
    let ok = s.y >= SEA_LEVEL + SHORE_BAND && (s.kind === 'stairs' || g.slope(x, z) <= MAX_SLOPE);
    if (ok && t.world.blockedAt(x, z, PLAYER_RADIUS, PLAYER_TOP, s.y)) ok = false;
    state[n] = ok ? 1 : -1;
    return ok;
  };
  const legit = (x: number, z: number) => insideIsland(t, x, z) || t.walkable.some((w) => x >= w.obb.minX && x <= w.obb.maxX && z >= w.obb.minZ && z <= w.obb.maxZ);
  const seen = new Uint8Array(W * H);
  const si = Math.floor((t.spawn.x - x0) / CELL), sj = Math.floor((t.spawn.z - z0) / CELL);
  let leak = '';
  if (!standable(si, sj)) errors.push('spawn is blocked');
  else {
    const stack = [sj * W + si];
    seen[sj * W + si] = 1;
    while (stack.length) {
      const c = stack.pop()!, i = c % W, j = (c - i) / W;
      stats.reached++;
      if (!leak && !legit(cx(i), cz(j))) leak = `leak: player can walk off the island at (${cx(i).toFixed(1)}, ${cz(j).toFixed(1)})`;
      if (ys[c] < SEA_LEVEL + SHORE_BAND) errors.push(`walkable cell below water at (${cx(i).toFixed(1)}, ${cz(j).toFixed(1)})`);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) { if (!leak) leak = 'leak: player can reach the edge of the world'; continue; }
        const n = nj * W + ni;
        if (seen[n] || !standable(ni, nj) || Math.abs(ys[n] - ys[c]) > STEP_UP_MAX) continue;
        seen[n] = 1; stack.push(n);
      }
    }
  }
  if (leak) errors.push(leak);
  const reach = (x: number, z: number, r: number) => {
    const n = Math.ceil(r / CELL), ci = Math.floor((x - x0) / CELL), cj = Math.floor((z - z0) / CELL);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      if (i >= 0 && j >= 0 && i < W && j < H && seen[j * W + i] && Math.hypot(cx(i) - x, cz(j) - z) <= r) return true;
    }
    return false;
  };
  if (!reach(t.door.x, t.door.z, 1.0)) errors.push('unreachable library door');
  for (const m of t.layout.mustReach) if (!reach(m.x, m.z, 1.0)) errors.push(`unreachable ${m.id}`);

  // 3. terrace cliff edges are closed: just outside there is a real drop, a wall, steep ground, water, or a connecting stairs/lane
  for (const tr of g.terraces) {
    if (tr.def.edge === 'slope') continue;
    const sb = shapeBounds(tr.def.shape, 1.2);
    let bad: [number, number] | null = null;
    for (let x = sb.x0; x <= sb.x1 && !bad; x += 0.5) for (let z = sb.z0; z <= sb.z1 && !bad; z += 0.5) {
      const d = distOutside(tr.def.shape, x, z);
      if (d < 0.5 || d > 0.9) continue; // the ring just past the near-vertical band
      if (g.terraces.some((o) => o !== tr && Math.abs(o.def.y - tr.def.y) < 0.05 && distOutside(o.def.shape, x, z) < 1.2)) continue; // beside a linked terrace of the same height: walking round its side wall leads onto it legitimately
      if (!openOutside(g, t, tr.def.shape, x, z, tr.def.y)) continue;
      bad = [x, z];
    }
    if (bad) { stats.openEdges++; errors.push(`terrace ${tr.def.id}: edge is open at (${bad[0].toFixed(1)}, ${bad[1].toFixed(1)}), close it with a cliff or a wall`); }
  }
  // 4. building skirt coverage: under every house with a stone skirt the ground stays inside [y - skirt + 0.1, y + 0.05]
  const table = t.layout.kitSet ? KIT_SETS[t.layout.kitSet].table : KIT;
  const bad = new Set<string>();
  for (const c of t.colliders) {
    const p = c.placed, skirt = table[p.kit]?.skirt;
    if (skirt === undefined || bad.has(`${p.id}`)) continue;
    if (!skirtCovers(g, c.obb, p.y, skirt * t.scale)) { bad.add(`${p.id}`); errors.push(`building skirt coverage: ${p.kit}#${p.id} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) y=${p.y.toFixed(2)}: ground leaves a gap or pokes through`); }
  }
  // 5. the ground under every walkable pier shape equals the deck top, so feet and rails stand on the deck
  for (const w of t.layout.walkable) {
    let worst = 0;
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) {
      const lx = (i / 4 - 1) * w.hx * 0.98, lz = (j / 2 - 1) * w.hz * 0.98, // strictly inside: the exact boundary belongs to the coast drop
        r = ((w.rotDeg ?? 0) * Math.PI) / 180;
      const x = w.x + lx * Math.cos(r) + lz * Math.sin(r), z = w.z - lx * Math.sin(r) + lz * Math.cos(r);
      worst = Math.max(worst, Math.abs(g.groundHeight(x, z) - PIER_DECK_TOP));
    }
    if (worst > PIER_TOL) errors.push(`pier ground: under the walkable shape at (${w.x}, ${w.z}) the ground is ${worst.toFixed(2)} m off the deck top`);
  }
  return { errors, warnings, stats };
}

/**
 * Could a player standing just outside a terrace (at (x, z), a bit past the steep band) simply walk onto it?
 * Tried with the real movement rules, so a low but steep step, a wall or water counts as closed. Stairs and lanes are meant connections.
 */
function openOutside(g: Terrain, t: Town, shape: Parameters<typeof distOutside>[0], x: number, z: number, y: number): boolean {
  const s = g.sample(x, z);
  if (s.kind === 'stairs' || s.kind === 'lane') return false;
  const e = 0.05, gx = distOutside(shape, x + e, z) - distOutside(shape, x - e, z), gz = distOutside(shape, x, z + e) - distOutside(shape, x, z - e), l = Math.hypot(gx, gz);
  if (l < 1e-9) return false;
  const p = { x, z };
  for (let i = 0; i < 16; i++) moveOnGround(t.world, g, p, (-gx / l) * 0.1, (-gz / l) * 0.1, PLAYER_RADIUS);
  return distOutside(shape, p.x, p.z) === 0 && Math.abs(g.groundHeight(p.x, p.z) - y) < 0.05;
}
