import { insideIsland, laneClearAt, isBuilding, type Town } from './generate';
import { obbsOverlap } from './obb';
import { pointAt, type PointAt } from './lanes';
import { PLAYER_RADIUS } from '../../config';
import { KIT } from './kitMeta';
import { KIT_SETS } from './kitSets';
import { auditTerrain } from '../terrain/audit';
import { PLAYER_TOP } from './collide';
import { rimViolations } from './rimWalk';
import { decorViolations, groundViolations, panelViolations } from './decor';

export interface Report { errors: string[]; warnings: string[]; stats: { colliders: number; reached: number; cells: number; minLaneClear: number } }
export const MIN_LANE_CLEAR = 2.4;

/** The decor rules run for layouts that switch the options on; `opts` forces a rule on or off (the unit test checks a layout the generator did not protect). */
export interface RuleOpts { decor?: boolean; ground?: boolean; panels?: boolean; rim?: boolean }
export function validateTown(t: Town, opts: RuleOpts = {}): Report {
  const errors: string[] = [], warnings: string[] = [];
  if (opts.decor ?? t.layout.decorOverlap) errors.push(...decorViolations(t));
  if (opts.ground ?? t.layout.houses?.groundMode === 'min-ends') errors.push(...groundViolations(t));
  if (opts.rim ?? t.layout.edgeRule) errors.push(...rimViolations(t));
  if (opts.panels ?? t.layout.lineRules?.panelMode === 'flush') errors.push(...panelViolations(t, t.layout.lineRules?.wallPanel ?? 'ivy_panel'));
  const k = t.scale;

  // 1. buildings never overlap
  const table = t.layout.kitSet ? KIT_SETS[t.layout.kitSet].table : KIT;
  const b = t.colliders.filter((c) => isBuilding(c.placed.kit, table));
  const seen = new Set<string>();
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    if (b[i].placed === b[j].placed) continue;
    if (obbsOverlap(b[i].obb, b[j].obb)) {
      const key = `${b[i].placed.id}-${b[j].placed.id}`;
      if (!seen.has(key)) { seen.add(key); errors.push(`overlap ${b[i].placed.kit}#${b[i].placed.id} with ${b[j].placed.kit}#${b[j].placed.id}`); }
    }
  }

  // 2. every lane keeps >= 2.4 m clear everywhere
  const sc: PointAt = { x: 0, z: 0, tx: 0, tz: 0, nx: 0, nz: 0 };
  const blocked = (x: number, z: number) => t.world.blockedAt(x, z, 0, PLAYER_TOP, t.terrain.groundHeight(x, z));
  let minClear = Infinity;
  for (const l of t.lanes) {
    let worst = Infinity, at = 0;
    for (let s = 0; s <= l.curve.length; s += 0.4 * k) {
      const w = laneClearAt(blocked, l.curve, s, l.half, sc);
      if (t.terrain.onStairs(sc.x, sc.z)) continue; // a kit flight is as wide as the kit makes it (2.3 m between its side walls)
      if (w < worst) { worst = w; at = s; }
    }
    minClear = Math.min(minClear, worst);
    if (worst < MIN_LANE_CLEAR * k - 0.15) errors.push(`lane ${l.def.id} clear width ${worst.toFixed(2)} m at s=${at.toFixed(1)} (< ${MIN_LANE_CLEAR})`);
  }

  // 3. terrain towns: the height-aware flood fill and terrace checks live in auditTerrain
  if (!t.terrain.flat) {
    const a = auditTerrain(t);
    errors.push(...a.errors); warnings.push(...a.warnings);
    if (t.skipped.length) warnings.push(`${t.skipped.length} scatter items did not fit: ${t.skipped.join(', ')}`);
    return { errors, warnings, stats: { colliders: t.colliders.length, reached: a.stats.reached, cells: a.stats.cells, minLaneClear: minClear } };
  }

  // flood fill with the player circle: reachability and leaks (flat towns)
  const cell = 0.25;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of t.island) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (const w of t.walkable) { x0 = Math.min(x0, w.obb.minX); x1 = Math.max(x1, w.obb.maxX); z0 = Math.min(z0, w.obb.minZ); z1 = Math.max(z1, w.obb.maxZ); }
  x0 -= 4; z0 -= 4; x1 += 4; z1 += 4;
  const W = Math.ceil((x1 - x0) / cell), H = Math.ceil((z1 - z0) / cell);
  const seenCell = new Uint8Array(W * H);
  const cx = (i: number) => x0 + (i + 0.5) * cell, cz = (j: number) => z0 + (j + 0.5) * cell;
  const legit = (x: number, z: number) => insideIsland(t, x, z) || t.walkable.some((w) => x >= w.obb.minX && x <= w.obb.maxX && z >= w.obb.minZ && z <= w.obb.maxZ);
  const si = Math.floor((t.spawn.x - x0) / cell), sj = Math.floor((t.spawn.z - z0) / cell);
  let reached = 0, leak = '';
  if (t.world.blockedAt(t.spawn.x, t.spawn.z, PLAYER_RADIUS)) errors.push('spawn is blocked');
  else {
    const stack: number[] = [sj * W + si];
    seenCell[sj * W + si] = 1;
    while (stack.length) {
      const c = stack.pop()!, i = c % W, j = (c - i) / W;
      reached++;
      if (!leak && !legit(cx(i), cz(j))) leak = `leak: player can walk off the island at (${cx(i).toFixed(1)}, ${cz(j).toFixed(1)})`;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) { if (!leak) leak = 'leak: player can reach the edge of the world'; continue; }
        const n = nj * W + ni;
        if (seenCell[n]) continue;
        seenCell[n] = 1;
        if (!t.world.blockedAt(cx(ni), cz(nj), PLAYER_RADIUS)) stack.push(n);
      }
    }
  }
  if (leak) errors.push(leak);
  const reach = (x: number, z: number, r: number) => {
    const n = Math.ceil(r / cell);
    const ci = Math.floor((x - x0) / cell), cj = Math.floor((z - z0) / cell);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      if (i < 0 || j < 0 || i >= W || j >= H || !seenCell[j * W + i]) continue;
      if (Math.hypot(cx(i) - x, cz(j) - z) > r) continue;
      if (!t.world.blockedAt(cx(i), cz(j), PLAYER_RADIUS)) return true;
    }
    return false;
  };
  if (!reach(t.door.x, t.door.z, 1.0 * k)) errors.push('unreachable library door');
  for (const m of t.layout.mustReach) if (!reach(m.x * k, m.z * k, 1.0 * k)) errors.push(`unreachable ${m.id}`);
  for (const l of t.lanes) {
    for (const [s, name] of [[0, 'start'], [l.curve.length, 'end']] as const) {
      const p = pointAt(l.curve, s, sc);
      if (!reach(p.x, p.z, 1.2 * k)) errors.push(`lane ${l.def.id} ${name} not connected`);
    }
  }
  if (t.skipped.length) warnings.push(`${t.skipped.length} scatter items did not fit: ${t.skipped.join(', ')}`);
  return { errors, warnings, stats: { colliders: t.colliders.length, reached, cells: W * H, minLaneClear: minClear } };
}
