import { SEA_LEVEL, SHORE_BAND, TERRAIN_PLACE } from '../../config';
import type { BoxDef, Disc, LaneDef, LineRules, SpecialDef, TownLayout } from '../layouts/types';
import { buildTerrain } from '../terrain/heightmodel';
import { distOutside } from '../terrain/shapes';
import type { Terrain } from '../terrain/spec';
import { CollisionWorld } from './collide';
import { buildCurve, nearestOnCurve, pointAt, type Curve, type PointAt } from './lanes';
import { KIT, backZ, frontZ, type KitTable } from './kitMeta';
import { KIT_SETS } from './kitSets';
import { distToObb, makeObb, obbsOverlap, type Obb } from './obb';
import { mulberry32 } from './rng';
import { skirtCovers } from '../terrain/skirt';
import { FRONT, GROUND_TOL, decorBox, frontBoxes, decorConflict, decorRelevant, footBox, groundSamples, isFreeProp, stairKeepOut, wallishKits, type DecorCtx } from './decor';

export interface Placed {
  id: number; kit: string; x: number; y: number; z: number; rotY: number; scale: number; tag: string;
  /** seeded palette picks; the theme resolves them (modulo its list length) */
  wallVar: number; roofVar: number;
  /** extra x scale (wire spans stretched to fit between two poles) */
  stretch?: number;
}
export interface Collider { obb: Obb; placed: Placed }
export interface TownLane { def: LaneDef; curve: Curve; half: number }
export interface Box { x: number; z: number; hx: number; hz: number; rotY: number; obb: Obb }
export interface Town {
  layout: TownLayout; scale: number;
  placed: Placed[]; colliders: Collider[]; world: CollisionWorld;
  lanes: TownLane[]; plaza: Disc; forecourts: Disc[];
  /** ground heights; the shared FLAT_TERRAIN (y = 0 everywhere) when the layout has no terrain section */
  terrain: Terrain;
  island: [number, number][]; walkable: Box[]; reserve: Box[];
  spawn: { x: number; z: number; yaw: number };
  door: { x: number; z: number };
  exit: { x: number; z: number; yaw: number };
  /** scatter items that did not fit */
  skipped: string[];
  /** decor overlap pass (layouts with decorOverlap): placements it rejected or moved along the wall, per kit */
  decor?: { rejected: Record<string, number>; shifted: Record<string, number> };
}

export const WALL_VARIANTS = 5;
export const ROOF_VARIANTS = 3;
const STEP = 0.1;
/** quay wall at a pier: clearance beside the deck (m), strip width used to find the deck, a leftover shorter than QUAY_SLIVER is left open */
const QUAY_PAD = 0.05, QUAY_STRIP = 1.2, QUAY_SLIVER = 0.15;
const EXTRAS = [0, 0.1, 0.2, 0.35, 0.5, 0.7, 0.9];
const CORRIDOR_TOL = 0.06;
const MIN_CLEAR = 2.4;
const DETACHED_G = ['house_fachwerk_a', 'house_fachwerk_b', 'house_fachwerk_c', 'house_stone_d', 'house_pastel_e', 'house_brick_f'];
const ROW_BASES_G = [...DETACHED_G, 'house_cottage', 'house_arch'];
const WALLS_G = ['stone_wall_section', 'hedge_section', 'fence_section'];
/** height of the pole crossarm and of lantern strings above their foot */
const POLE_ARM_Y = 6.6;
const STRING_Y = 4.3;
const BUILDING_ROLES = new Set(['house', 'entrance', 'landmark']);
const rad = (d: number) => (d * Math.PI) / 180;
export const isBuilding = (kit: string, table: KitTable = KIT) => BUILDING_ROLES.has(table[kit].role);

function polyInside(poly: [number, number][], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function distToEdges(poly: [number, number][], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return best;
}
export const insideIsland = (t: { island: [number, number][] }, x: number, z: number) => polyInside(t.island, x, z);

/** Free width across the lane at arc length s: contiguous open run through the centre line, capped at the lane width. */
export function laneClearAt(
  blocked: (x: number, z: number) => boolean, curve: Curve, s: number, half: number, scratch: PointAt,
): number {
  const p = pointAt(curve, s, scratch);
  if (blocked(p.x, p.z)) return 0;
  const step = 0.1;
  let left = 0, right = 0;
  while (left < half + 0.3 && !blocked(p.x - p.nx * (left + step), p.z - p.nz * (left + step))) left += step;
  while (right < half + 0.3 && !blocked(p.x + p.nx * (right + step), p.z + p.nz * (right + step))) right += step;
  return left + right;
}

export function generateTown(layout: TownLayout, scale = 1): Town {
  const k = scale;
  /** wall palette size; the theme maps the pick onto its own list */
  const WV = layout.houses?.wallVariants ?? WALL_VARIANTS;
  const meta: KitTable = layout.kitSet ? KIT_SETS[layout.kitSet].table : KIT;
  const width = (kit: string, kk: number) => meta[kit].fp[0] * kk;
  const DETACHED = layout.houses?.detached ?? DETACHED_G, ROW_BASES = layout.houses?.rowBases ?? ROW_BASES_G, WALLS = layout.houses?.fillers ?? WALLS_G;
  const world = new CollisionWorld(4);
  const DECOR = !!layout.decorOverlap, MIN_ENDS = layout.houses?.groundMode === 'min-ends';
  const dctx: DecorCtx = { meta, wallish: wallishKits({ layout }) };
  const decor: { kit: string; box: Obb }[] = [];
  const decorStats = { rejected: {} as Record<string, number>, shifted: {} as Record<string, number> };
  const bump = (m: Record<string, number>, kit: string) => { m[kit] = (m[kit] ?? 0) + 1; };
  const placed: Placed[] = [];
  const colliders: Collider[] = [];
  const owner = new Map<Obb, Placed>();
  const skipped: string[] = [];
  const scratchHit: Obb[] = [];
  const scratchPt: PointAt = { x: 0, z: 0, tx: 0, tz: 0, nx: 0, nz: 0 };

  const island = layout.island.map(([x, z]) => [x * k, z * k] as [number, number]);
  const plaza: Disc = { ...layout.plaza, x: layout.plaza.x * k, z: layout.plaza.z * k, r: layout.plaza.r * k };
  const forecourts = layout.forecourts.map((d) => ({ ...d, x: d.x * k, z: d.z * k, r: d.r * k }));
  const toBox = (b: BoxDef): Box => {
    const rotY = rad(b.rotDeg ?? 0);
    return { x: b.x * k, z: b.z * k, hx: b.hx * k, hz: b.hz * k, rotY, obb: makeObb({ cx: 0, cy: 1, cz: 0, sx: b.hx * 2 * k, sy: 2, sz: b.hz * 2 * k }, { x: b.x * k, y: 0, z: b.z * k, rotY, scale: 1 }) };
  };
  const reserve = layout.reserve.map(toBox);
  const walkable = layout.walkable.map(toBox);
  const lanes: TownLane[] = layout.lanes.map((def) => ({ def, curve: buildCurve({ points: def.points }, k), half: (def.width * k) / 2 }));
  if (layout.terrain && k !== 1) console.warn('[terrain] authored in world meters; KIT_SCALE other than 1 is not applied to it');
  const terrain = buildTerrain(layout.terrain, {
    lanes: lanes.map((l) => ({ id: l.def.id, curve: l.curve, half: l.half })), island,
    walkable: layout.walkable.map((b) => ({ x: b.x * k, z: b.z * k, hx: b.hx * k, hz: b.hz * k, rotDeg: b.rotDeg })),
  });
  /** Height for a new object: an explicit number, the level of the owning terrace, or (default) the ground at its center. */
  const levelFor = (x: number, z: number, y?: number | 'ground', snap?: 'terrace'): number => {
    if (typeof y === 'number') return y;
    if (snap === 'terrace') {
      const s = terrain.sample(x, z);
      const owner = s.kind === 'terrace' ? terrain.terraces.find((tt) => tt.def.id === s.id) : undefined;
      if (owner) return owner.def.y;
    }
    return terrain.groundHeight(x, z);
  };

  // corridor samples: houses and walls keep out of every lane
  const cx: number[] = [], cz: number[] = [], ch: number[] = [];
  for (const l of lanes) for (let s = 0; s <= l.curve.length; s += 0.4 * k) {
    const p = pointAt(l.curve, s, scratchPt); cx.push(p.x); cz.push(p.z); ch.push(l.half);
  }
  const discs = [plaza, ...forecourts];

  let nextId = 0;
  const addPlaced = (kit: string, x: number, z: number, rotY: number, tag: string, y?: number, wallVar = 0, roofVar = 0, stretch = 1, mul = 1): Placed => {
    y = y ?? terrain.groundHeight(x, z);
    if (MIN_ENDS && dctx.wallish.has(kit)) y = Math.min(y, ...groundSamples(terrain, meta, kit, x, z, rotY, k * mul, stretch)); // lowest of both ends and the middle
    if (DECOR) {
      const fr = frontBoxes(meta, kit, x, y, z, rotY, k * mul);
      if (fr.length) for (const box of fr) decor.push({ kit: FRONT, box });
      else if (decorRelevant(dctx, kit)) decor.push({ kit, box: decorBox(meta, kit, x, y, z, rotY, k * mul, stretch) });
    }
    const p: Placed = { id: nextId++, kit, x, y, z, rotY, scale: k * mul, tag, wallVar, roofVar };
    if (stretch !== 1) p.stretch = stretch;
    placed.push(p);
    for (const c of meta[kit].cols) {
      const obb = makeObb({ cx: c[0] * stretch, cy: c[1], cz: c[2], sx: c[3] * stretch, sy: c[4], sz: c[5] }, { x, y, z, rotY, scale: k * mul });
      world.add(obb); colliders.push({ obb, placed: p }); owner.set(obb, p);
    }
    return p;
  };
  const obbsFor = (kit: string, x: number, z: number, rotY: number, stretch = 1, mul = 1): Obb[] =>
    meta[kit].cols.map((c) => makeObb({ cx: c[0] * stretch, cy: c[1], cz: c[2], sx: c[3] * stretch, sy: c[4], sz: c[5] }, { x, y: 0, z, rotY, scale: k * mul }));

  /** Largest height difference allowed across a footprint (corners and center); houses hide the rest under their stone skirt. */
  interface Check { ends?: boolean; shore?: boolean; corridor?: boolean; inside?: boolean; ignore?: Set<string>; flatTol?: number; skirt?: number; y?: number }
  /** the ground under both ends and the middle of a fence or wall box differs by no more than GROUND_TOL */
  const endsLevel = (o: Obb): boolean => {
    const a = terrain.groundHeight(o.cx - o.hx * o.cos, o.cz + o.hx * o.sin), b = terrain.groundHeight(o.cx, o.cz), c = terrain.groundHeight(o.cx + o.hx * o.cos, o.cz - o.hx * o.sin);
    return Math.max(a, b, c) - Math.min(a, b, c) <= GROUND_TOL;
  };
  const levelOk = (o: Obb, tol: number): boolean => {
    let lo = Infinity, hi = -Infinity;
    const at = (x: number, z: number) => {
      if (terrain.onStairs(x, z)) return false;
      const y = terrain.groundHeight(x, z);
      if (y < lo) lo = y;
      if (y > hi) hi = y;
      return true;
    };
    if (!at(o.cx, o.cz)) return false;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      if (!at(o.cx + sx * o.hx * o.cos + sz * o.hz * o.sin, o.cz - sx * o.hx * o.sin + sz * o.hz * o.cos)) return false;
    }
    return hi - lo <= tol && lo >= SEA_LEVEL + SHORE_BAND;
  };
  /** Skirt rule: the ground under every sample of the footprint stays within [y - skirt + 0.1, y + 0.05], so no skirt gap or floating house shows. */
  const skirtOk = (o: Obb, y: number, skirt: number): boolean => skirtCovers(terrain, o, y, skirt);
  const isFree = (obbs: Obb[], chk: Check): boolean => {
    for (const o of obbs) {
      if (chk.ends && !terrain.flat && !chk.shore && !endsLevel(o)) return false;
      if (!terrain.flat && !chk.shore) { // a quay wall stands on the shore line, where the ground drops to the sea: no flatness or sea test
        if (chk.skirt !== undefined && chk.y !== undefined) { if (!skirtOk(o, chk.y, chk.skirt)) return false; }
        else if (!levelOk(o, chk.flatTol ?? TERRAIN_PLACE.prop)) return false;
      }
      for (const r of reserve) if (obbsOverlap(o, r.obb)) return false;
      const near = world.query(o.minX, o.minZ, o.maxX, o.maxZ, scratchHit);
      for (let i = 0; i < near.length; i++) {
        if (chk.ignore?.has(owner.get(near[i])?.tag ?? '')) continue;
        if (obbsOverlap(o, near[i])) return false;
      }
      if (chk.corridor) {
        for (let i = 0; i < cx.length; i++) {
          const m = ch[i] + 1;
          if (cx[i] < o.minX - m || cx[i] > o.maxX + m || cz[i] < o.minZ - m || cz[i] > o.maxZ + m) continue;
          if (distToObb(o, cx[i], cz[i]) < ch[i] - CORRIDOR_TOL * k) return false;
        }
        for (const d of discs) if (distToObb(o, d.x, d.z) < d.r - CORRIDOR_TOL * k) return false;
      }
      if (chk.inside) {
        const ex = o.hx, ez = o.hz;
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const x = o.cx + sx * ex * o.cos + sz * ez * o.sin, z = o.cz - sx * ex * o.sin + sz * ez * o.cos;
          if (!polyInside(island, x, z) || distToEdges(island, x, z) < 0.6 * k) return false;
        }
      }
    }
    return true;
  };

  const rowRng = mulberry32(layout.seed);
  const propRng = mulberry32(layout.seed + 101);
  const edgeRng = mulberry32(layout.seed + 202);
  /** only drawn from when a rule asks for a scale range, so towns without one keep their sequences */
  const scaleRng = mulberry32(layout.seed + 303);
  const drawScale = (range?: [number, number]) => (range ? range[0] + scaleRng() * (range[1] - range[0]) : 1);
  /** lowest ground under a footprint: rocks and stacks sit with their foot in the slope, so the low side is buried */
  const lowestGround = (obbs: Obb[], x: number, z: number) => {
    let lo = terrain.groundHeight(x, z);
    for (const o of obbs) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) lo = Math.min(lo, terrain.groundHeight(o.cx + sx * o.hx * o.cos + sz * o.hz * o.sin, o.cz - sx * o.hx * o.sin + sz * o.hz * o.cos));
    return lo;
  };

  // ---- 1. specials (authoritative) ----
  const place = (s: SpecialDef, tag = s.tag ?? 'special') => {
    const mul = drawScale(s.scale);
    return addPlaced(s.kit, s.x * k, s.z * k, rad(s.rotDeg), tag, levelFor(s.x * k, s.z * k, s.y, s.snap), Math.floor(rowRng() * WV), Math.floor(rowRng() * ROOF_VARIANTS), 1, mul);
  };
  let library: Placed | undefined;
  for (const s of layout.specials) { const p = place(s); if (s.tag === 'library') library = p; }
  // Kit flights sit exactly on the terrain stairs features: origin at the bottom edge, climbing toward local -Z.
  for (const st of terrain.stairs) {
    if (!st.def.kit) continue;
    addPlaced(st.def.kit, st.def.x * k, st.def.z * k, Math.atan2(-st.dx, -st.dz), 'stairs', st.def.y0);
  }

  // ---- 3b. retaining walls hold the edges of cliff terraces wherever the ground beside them differs ----
  const WALL_KITS = layout.houses?.walls ?? { low: 'retaining_wall_section', tall: 'retaining_wall_tall' };
  const wallKit = (drop: number) => (drop > 1.55 ? WALL_KITS.tall : WALL_KITS.low);
  const addWalls = () => {
    for (const { def } of terrain.terraces) {
      if (!def.walls || def.edge === 'slope' || !('rect' in def.shape) || !meta[WALL_KITS.low]) continue;
      const r = def.shape.rect, rot = rad(r.rotDeg ?? 0), cs = Math.cos(rot), sn = Math.sin(rot);
      // local rect axes: u = (cos, -sin), v = (sin, cos); the four edges with their outward normals
      const edges: [number, number, number, number, number][] = [
        [r.hx, 0, 1, 0, r.hz], [-r.hx, 0, -1, 0, r.hz], [0, r.hz, 0, 1, r.hx], [0, -r.hz, 0, -1, r.hx],
      ];
      for (const [lx, lz, nxl, nzl, half] of edges) {
        const ox = nxl * cs + nzl * sn, oz = -nxl * sn + nzl * cs; // outward normal in the world
        const ex = r.x + lx * cs + lz * sn, ez = r.z - lx * sn + lz * cs; // edge midpoint
        const tx = -oz, tz = ox; // along the edge
        for (let s = -half + 1; s <= half - 1 + 1e-6; s += 2) {
          const px = ex + tx * s, pz = ez + tz * s;
          const out = terrain.groundHeight(px + ox * 1.1, pz + oz * 1.1), dy = out - def.y;
          // another terrace of the same height next to this edge (a link to a side branch) is a meant opening
          const linked = (a: number) => terrain.terraces.some((o) => o.def !== def && Math.abs(o.def.y - def.y) < 0.05 && distOutside(o.def.shape, px + tx * a + ox * 1.1, pz + tz * a + oz * 1.1) < 0.05) || terrain.kind(px + tx * a + ox * 1.1, pz + tz * a + oz * 1.1) === 'lane';
          if ([-0.5, 0, 0.5].some(linked)) continue;
          // a wall 2 m wide must not reach a flight or its side walls: probe the centre and both ends
          const nearStairs = [-0.9, 0, 0.9].some((a) => [-0.5, 0.5, 1.6].some((b) => terrain.onStairs(px + tx * a + ox * b, pz + tz * a + oz * b)));
          if (nearStairs) continue;
          // an uphill cut: the wall stands on the terrace edge and its face looks at the lane; a drop: its top is flush with the terrace;
          // where hill and terrace meet at the same height a low wall still closes the edge (every cliff edge is walled)
          const level = Math.abs(dy) < 0.25, up = dy >= 0.25, kit = wallKit(Math.abs(dy));
          const depth = (meta[kit].fp[1] * k) / 2;
          const sgn = level ? 0 : up ? 1 : -1, face = up ? -1 : 1;
          const cx2 = px + ox * depth * sgn, cz2 = pz + oz * depth * sgn;
          const rotY = Math.atan2(ox * face, oz * face);
          const y = up || level ? def.y : def.y - meta[kit].h * k;
          const put = (qx: number, qz: number, stretch: number) => { // walls meet at the corners
            if (!isFree(obbsFor(kit, qx, qz, rotY, stretch), { ignore: new Set(['edge', 'wall']), flatTol: 20, ends: MIN_ENDS })) return false;
            addPlaced(kit, qx, qz, rotY, 'wall', y, 0, 0, stretch);
            return true;
          };
          // where the ends differ by more than GROUND_TOL the piece is split into two half pieces, each tested on its own
          if (!put(cx2, cz2, 1) && MIN_ENDS) for (const a of [-0.5, 0.5]) put(cx2 + tx * a, cz2 + tz * a, 0.5);
        }
      }
    }
  };
  if (!terrain.flat) addWalls();

  // ---- 2. house chains ----
  const used = new Map<string, number>();
  const pickBase = (pool: string[], prev: string): string => {
    let best = '', bestUse = Infinity;
    for (let i = 0; i < 3; i++) {
      const c = pool[Math.floor(rowRng() * pool.length)];
      if (c === prev) continue;
      const u = used.get(c) ?? 0;
      if (u < bestUse) { best = c; bestUse = u; }
    }
    if (!best) best = pool.find((c) => c !== prev) ?? pool[0];
    used.set(best, (used.get(best) ?? 0) + 1);
    return best;
  };

  /**
   * Walk along a curve and drop pieces edge to edge. A piece goes at the first arc length where it
   * touches nothing, keeps out of the lanes, and (for houses) stays on the island.
   */
  const runChain = (
    curve: Curve, s0: number, s1: number, side: 1 | -1, half: number,
    next: (first: boolean, remaining: number, prevBase: string) => { kit: string; base: string; tag: string } | null,
    mode: 'lane' | 'edge', chk: Check,
  ) => {
    let edge = s0, prevBase = '', first = true, prevWall = -1;
    const out: Placed[] = [];
    while (edge < s1 - 0.5 * k) {
      let done: Placed | null = null;
      for (let attempt = 0; attempt < 6 && !done; attempt++) {
        const pick = next(first, s1 - edge, prevBase);
        if (!pick) return out;
        const w = width(pick.kit, k);
        for (let c = edge + w / 2; c <= s1 - w / 2 + 1e-9 && !done; c += STEP * k) {
          const pt = pointAt(curve, c, scratchPt);
          const extras = mode === 'lane' ? EXTRAS : [0];
          for (const e of extras) {
            const lat = mode === 'lane' ? side * (half + frontZ(pick.kit, meta) * k + e * k) : 0;
            const rotY = mode === 'lane' ? Math.atan2(-side * pt.nx, -side * pt.nz) : Math.atan2(-pt.tz, pt.tx);
            const x = pt.x + pt.nx * lat, z = pt.z + pt.nz * lat;
            if (!isFree(obbsFor(pick.kit, x, z, rotY), chk.skirt === undefined ? chk : { ...chk, y: levelFor(x, z) })) continue;
            let wv = Math.floor(rowRng() * WV);
            if (wv === prevWall) wv = (wv + 1 + Math.floor(rowRng() * (WV - 1))) % WV;
            prevWall = wv;
            done = addPlaced(pick.kit, x, z, rotY, pick.tag, undefined, wv, Math.floor(rowRng() * ROOF_VARIANTS));
            edge = c + w / 2; prevBase = pick.base; first = false;
            break;
          }
        }
      }
      if (!done) break;
      out.push(done);
    }
    return out;
  };

  const houseNext = (first: boolean, remaining: number, prevBase: string) => {
    let base = pickBase(ROW_BASES, prevBase);
    const last = remaining - width(base + '_row', k) < 5.5 * k;
    if (first || last) {
      if (!DETACHED.includes(base)) base = pickBase(DETACHED, prevBase);
      return { kit: base, base, tag: 'cap' };
    }
    return { kit: base + '_row', base, tag: 'row' };
  };
  const houseChk: Check = { corridor: true, inside: true, flatTol: TERRAIN_PLACE.building, skirt: layout.houses?.skirt };
  const fillChk: Check = { ...houseChk, ends: MIN_ENDS };

  // plaza ring first so lanes' rows fill in around it
  const ring = buildCurve({ arc: { cx: plaza.x / k, cz: plaza.z / k, r: plaza.r / k, from: 0, to: 360 } }, k);
  runChain(ring, 0, ring.length, -1, 0, houseNext, 'lane', houseChk);
  for (const l of lanes) for (const side of [1, -1] as const) runChain(l.curve, 0, l.curve.length, side, l.half, houseNext, 'lane', houseChk);

  // ---- 3. fillers close the gaps between houses and at lane ends ----
  const fillNext = (_f: boolean, _r: number, prev: string) => {
    const base = pickBase(WALLS, prev);
    return { kit: base, base, tag: 'filler' };
  };
  for (const l of lanes) for (const side of [1, -1] as const) runChain(l.curve, 0, l.curve.length, side, l.half, fillNext, 'lane', fillChk);


  /** Shore rocks may stand in the shallows, but never in the pier gap or on the pier. */
  const SHORE = layout.houses?.shoreRocks;
  const placeRock = (kit: string, x: number, z: number, rot: number, mul = 1) => {
    const o = obbsFor(kit, x, z, rot, 1, mul);
    if (!terrain.flat && o.some((b) => reserve.some((r) => obbsOverlap(b, r.obb)) || walkable.some((w) => obbsOverlap(b, w.obb)))) return null;
    return addPlaced(kit, x, z, rot, 'outer', Math.max(terrain.groundHeight(x, z), SEA_LEVEL - 0.15), 0, 0, 1, mul);
  };

  /**
   * Where walkable boxes (a pier deck) cut a quay edge, as [from, to] distances along a -> b, padded by QUAY_PAD.
   * The padded gap is the deck width plus 2 * QUAY_PAD, so the wall ends flush at both deck edges.
   * shortcut: the interval is the projection of the box corners, exact for boxes square to the edge, wide for tilted ones.
   */
  const quayGaps = (a: [number, number], b: [number, number]): [number, number][] => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len;
    const strip = makeObb({ cx: 0, cy: 1, cz: 0, sx: len, sy: 2, sz: QUAY_STRIP }, { x: (a[0] + b[0]) / 2, y: 0, z: (a[1] + b[1]) / 2, rotY: Math.atan2(-tz, tx), scale: 1 });
    const out: [number, number][] = [];
    for (const w of walkable) {
      if (!obbsOverlap(strip, w.obb)) continue;
      let lo = Infinity, hi = -Infinity;
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cs = Math.cos(w.rotY), sn = Math.sin(w.rotY);
        const x = w.x + sx * w.hx * cs + sz * w.hz * sn, z = w.z - sx * w.hx * sn + sz * w.hz * cs;
        const d = (x - a[0]) * tx + (z - a[1]) * tz;
        lo = Math.min(lo, d); hi = Math.max(hi, d);
      }
      out.push([Math.max(0, lo - QUAY_PAD * k), Math.min(len, hi + QUAY_PAD * k)]);
    }
    return out.sort((p, q) => p[0] - q[0]);
  };
  /**
   * Quay wall along a -> b with gaps for the pier. Full pieces run from each end toward a gap; the leftover next to the
   * deck is closed by one shortened piece (scaled along its length), so the wall meets the deck edge instead of
   * stopping a piece short. Pieces are scaled in their colliders too.
   */
  const placeQuay = (a: [number, number], b: [number, number], gaps: [number, number][], chk: Check) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / len, tz = (b[1] - a[1]) / len, rotY = Math.atan2(-tz, tx);
    const w = width('quay_wall_section', k);
    const put = (from: number, to: number) => { // wall between two distances along the edge, a shortened piece next to `to`
      const dir = to >= from ? 1 : -1, L = Math.abs(to - from);
      let s = from;
      const piece = (c: number, stretch: number) => {
        const x = a[0] + tx * c, z = a[1] + tz * c;
        if (!isFree(obbsFor('quay_wall_section', x, z, rotY, stretch), chk)) return;
        addPlaced('quay_wall_section', x, z, rotY, 'edge', undefined, Math.floor(rowRng() * WV), Math.floor(rowRng() * ROOF_VARIANTS), stretch);
      };
      for (; Math.abs(s - from) + w <= L + 1e-6; s += dir * w) piece(s + (dir * w) / 2, 1);
      const rest = L - Math.abs(s - from);
      if (rest > QUAY_SLIVER * k) piece(s + (dir * rest) / 2, rest / w); // shortcut: a leftover under QUAY_SLIVER stays open, raise it if a kit gets wider pieces
    };
    let cursor = 0;
    for (const [g0, g1] of gaps) { if (g0 > cursor) put(cursor, g0); cursor = g1; }
    if (cursor < len) put(len, cursor);
  };

  // ---- 4. island boundary from visible walls, hedges, fences, quay walls, rocks, trees ----
  const bIgnore = new Set(['edge']);
  const area = island.reduce((a, [x, z], i) => { const [x2, z2] = island[(i + 1) % island.length]; return a + (x * z2 - x2 * z); }, 0);
  void area;
  for (let i = 0; i < island.length; i++) {
    const a = island[i], b = island[(i + 1) % island.length];
    const style = layout.island[(i + 1) % island.length][2] ?? 'wall';
    const curve = buildCurve({ points: [[a[0] / k, a[1] / k], [b[0] / k, b[1] / k]] }, k);
    const next = style === 'quay'
      ? () => ({ kit: 'quay_wall_section', base: 'q', tag: 'edge' })
      : (_f: boolean, _r: number, prev: string) => { const base = pickBaseEdge(prev); return { kit: base, base, tag: 'edge' }; };
    const edgeChk: Check = { corridor: true, ignore: bIgnore, flatTol: TERRAIN_PLACE.wall, shore: style === 'quay', ends: MIN_ENDS };
    const gaps = style === 'quay' ? quayGaps(a, b) : [];
    if (gaps.length) placeQuay(a, b, gaps, edgeChk); else runChain(curve, 0, curve.length, 1, 0, next, 'edge', edgeChk);
    // outside the wall: rocks and trees so the shore does not look bare
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), tx = dx / len, tz = dz / len;
    let nx = tz, nz = -tx;
    if (polyInside(island, (a[0] + b[0]) / 2 + nx * 0.5, (a[1] + b[1]) / 2 + nz * 0.5)) { nx = -nx; nz = -nz; }
    if (style === 'wall') for (let s = 2 * k + edgeRng() * 3 * k; s < len - k; s += (6 + edgeRng() * 5) * k) {
      const off = (1.6 + edgeRng() * 1.6) * k;
      const kit = layout.edgeTrees ? layout.edgeTrees[Math.floor(edgeRng() * layout.edgeTrees.length)] : edgeRng() < 0.45 ? 'tree_pine' : 'tree_round';
      const tx2 = a[0] + tx * s + nx * off, tz2 = a[1] + tz * s + nz * off, rot = edgeRng() * 6.28;
      if (terrain.flat || terrain.groundHeight(tx2, tz2) >= SEA_LEVEL + SHORE_BAND) addPlaced(kit, tx2, tz2, rot, 'outer'); // no trees standing in the sea
    }
    const rock = (s: number, off: number, kit: string) => {
      const x = a[0] + tx * s + nx * off, z = a[1] + tz * s + nz * off, rot = edgeRng() * 6.28;
      return placeRock(kit, x, z, rot, drawScale(SHORE?.scale));
    };
    const rockKits = SHORE?.kits ?? ['rock_a', 'rock_b', 'rock_c'];
    for (let s = 1.5 * k; s < len; s += (4 + edgeRng() * 5) * k) rock(s, (0.9 + edgeRng() * 0.6) * k, rockKits[Math.floor(edgeRng() * rockKits.length)]);
    placeRock(SHORE ? rockKits[0] : 'rock_b', a[0], a[1], edgeRng() * 6.28, drawScale(SHORE?.scale));
  }
  function pickBaseEdge(prev: string): string {
    const c = WALLS.filter((w) => w !== prev);
    return c[Math.floor(edgeRng() * c.length)];
  }

  // ---- 5. props ----
  const blockedFn = (extra: Obb[]) => (x: number, z: number) => {
    if (world.blockedAt(x, z, 0, undefined, terrain.groundHeight(x, z))) return true;
    for (const o of extra) if (o.y0 < 1.8 && x >= o.minX && x <= o.maxX && z >= o.minZ && z <= o.maxZ && distToObb(o, x, z) === 0) return true;
    return false;
  };
  /** True when a piece at this spot shares no space with an earlier attachable, free prop or landmark (decorOverlap). */
  const decorFits = (kit: string, x: number, y: number, z: number, rotY: number, scale: number, stretch = 1): boolean => {
    if (!decorRelevant(dctx, kit)) return true;
    const box = decorBox(meta, kit, x, y, z, rotY, scale, stretch);
    for (const d of decor) if (d.box.minX <= box.maxX && box.minX <= d.box.maxX && d.box.minZ <= box.maxZ && box.minZ <= d.box.maxZ && decorConflict(dctx, kit, box, d.kit, d.box)) return false;
    return true;
  };
  /** Place a prop when it touches nothing and leaves every nearby lane at least MIN_CLEAR wide. */
  const keepOut = DECOR ? terrain.stairs.map(stairKeepOut) : [];
  /** sink: a plant standing on a slope, its foot this many meters into the ground */
  const tryProp = (kit: string, x: number, z: number, rotY: number, tag: string, y?: number, inside = false, scaleRange?: [number, number], offshore = false, sink?: number, stretch = 1): Placed | null => {
    const mul = drawScale(scaleRange), rock = meta[kit].role === 'rock' || (scaleRange !== undefined && meta[kit].cols.length > 0 && meta[kit].h > 3);
    const obbs = obbsFor(kit, x, z, rotY, stretch, mul);
    if (DECOR && isFreeProp(dctx, kit) && meta[kit].cols.length && keepOut.some((o) => obbsOverlap(footBox(meta, kit, x, z, rotY, k * mul), o))) { bump(decorStats.rejected, kit); return null; }
    if (!isFree(obbs, { ignore: new Set(['outer']), inside, ...(rock || sink !== undefined ? { flatTol: 99 } : {}), ...(offshore ? { shore: true } : {}), ...(MIN_ENDS && dctx.wallish.has(kit) ? { ends: true } : {}) })) return null;
    if (obbs.length) {
      const blocked = blockedFn(obbs);
      for (const l of lanes) {
        const n = nearestOnCurve(l.curve, x, z);
        if (n.dist > l.half + 2.5 * k) continue;
        for (let s = n.s - 3 * k; s <= n.s + 3 * k; s += 0.4 * k) {
          if (s < 0 || s > l.curve.length) continue;
          if (laneClearAt(blocked, l.curve, s, l.half, scratchPt) < (MIN_CLEAR + 0.2) * k) return null;
        }
      }
    }
    if (rock && y === undefined && !terrain.flat) y = Math.max(lowestGround(obbs, x, z) - 0.25 * mul, offshore ? SEA_LEVEL - 0.3 * mul : -Infinity);
    if (sink !== undefined && y === undefined) y = lowestGround(obbs, x, z) - sink;
    if (DECOR && !decorFits(kit, x, y ?? terrain.groundHeight(x, z), z, rotY, k * mul, stretch)) { bump(decorStats.rejected, kit); return null; }
    return addPlaced(kit, x, z, rotY, tag, y, Math.floor(propRng() * WV), Math.floor(propRng() * ROOF_VARIANTS), stretch, mul);
  };

  // lamp posts along the lanes, alternating sides
  const LAMP = layout.houses?.lamp ?? 'lamp_post_plain';
  lanes.forEach((l, li) => {
    let side: 1 | -1 = li % 2 ? 1 : -1;
    for (let s = 5 * k; s < l.curve.length - 2 * k; s += layout.lampSpacing * k) {
      const p = pointAt(l.curve, s, scratchPt);
      const lat = side * (l.half - 0.3 * k);
      tryProp(LAMP, p.x + p.nx * lat, p.z + p.nz * lat, 0, 'lamp');
      side = (side * -1) as 1 | -1;
    }
  });

  // scatter list from the layout
  for (const s of layout.scatter) {
    const at = (x: number, st: number) => tryProp(s.kit, x * k, s.z * k, rad(s.rotDeg), s.tag ?? 'scatter', s.y === undefined && s.snap === undefined ? undefined : levelFor(x * k, s.z * k, s.y, s.snap), !s.force, s.scale, !!s.force, s.sink, st);
    let p = at(s.x, 1);
    // fit 'shrink': a wall piece on a rim whose ground drops under one end is shortened and slid inward until both ends stand level
    if (!p && s.fit === 'shrink') {
      const c = Math.cos(rad(s.rotDeg)), half = meta[s.kit].fp[0] / 2;
      for (const st of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
        const sh = half * (1 - st);
        for (const sign of [-1, 1]) { p = at(s.x + sign * sh * c, st); if (p) break; }
        if (p) break;
      }
    }
    if (!p) skipped.push(`${s.kit}@${s.x},${s.z}`);
  }

  // ---- 5b. rule-driven dressing along lanes (poles + wire spans, lantern strings, plane trees, ivy on walls) ----
  const rules = layout.lineRules;
  if (rules) {
    const laneOf = (id: string) => lanes.find((l) => l.def.id === id);
    const buildingNear = (x: number, z: number, r: number) => {
      for (const o of world.query(x - r, z - r, x + r, z + r, scratchHit)) {
        const pl = owner.get(o);
        if (pl && (pl.tag === 'row' || pl.tag === 'cap' || pl.tag === 'special' || pl.tag === 'passage') && distToObb(o, x, z) < r) return true;
      }
      return false;
    };
    for (const r of rules.poles ?? []) {
      const l = laneOf(r.lane); if (!l) continue;
      const poles: Placed[] = [];
      for (let s = (r.from ?? 3) * k; s <= Math.min(r.to ?? Infinity, l.curve.length / k - 1) * k; s += r.spacing * k) {
        let q: Placed | null | undefined;
        nudge: for (const ds of [0, 1, -1, 2, -2]) for (const sd of [r.side, -r.side]) { // the wanted side first, then the other, nudged along the lane
          const p = pointAt(l.curve, Math.max(0, s + ds * k), scratchPt), lat = sd * (l.half + 0.55 * k);
          const px = p.x + p.nx * lat, pz = p.z + p.nz * lat;
          if (lanes.some((o) => o !== l && nearestOnCurve(o.curve, px, pz).dist < o.half + 1.2 * k)) continue; // keep off the side lanes
          q = tryProp('utility_pole', px, pz, Math.atan2(-p.tz, p.tx), 'pole', undefined);
          if (q) break nudge;
        }
        if (q) poles.push(q);
      }
      for (let i = 0; i + 1 < poles.length; i++) {
        const a = poles[i], b = poles[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z) - 1.8 * k;
        if (d < 2 * k || Math.abs(a.y - b.y) > 0.3 || d > 14 * k) continue; // across a flight of stairs the wire would climb: skip
        const ang = Math.atan2(-(b.z - a.z), b.x - a.x);
        const w = addPlaced('wire_span_10m', (a.x + b.x) / 2, (a.z + b.z) / 2, ang, 'attach', (a.y + b.y) / 2 + POLE_ARM_Y * k);
        w.stretch = d / (10 * k);
      }
    }
    for (const r of rules.strings ?? []) {
      const l = laneOf(r.lane); if (!l) continue;
      for (let s = (r.from ?? 4) * k; s <= Math.min(r.to ?? Infinity, l.curve.length / k - 2) * k; s += r.every * k) {
        const p = pointAt(l.curve, s, scratchPt), reach = l.half + 0.5 * k;
        if (terrain.onStairs(p.x, p.z) || !buildingNear(p.x + p.nx * reach, p.z + p.nz * reach, 0.9 * k) || !buildingNear(p.x - p.nx * reach, p.z - p.nz * reach, 0.9 * k)) continue;
        const sy = terrain.groundHeight(p.x, p.z) + (r.y ?? STRING_Y) * k, sRot = Math.atan2(-p.nz, p.nx), sStretch = (l.half * 2) / ((r.len ?? 3) * k);
        if (DECOR && !decorFits(r.kit ?? 'lantern_string', p.x, sy, p.z, sRot, k, sStretch)) { bump(decorStats.rejected, r.kit ?? 'lantern_string'); continue; }
        addPlaced(r.kit ?? 'lantern_string', p.x, p.z, sRot, 'attach', sy, 0, 0, sStretch);
      }
    }
    for (const r of rules.trees ?? []) {
      const l = laneOf(r.lane); if (!l) continue;
      let side: 1 | -1 = 1;
      for (let s = (r.from ?? 6) * k; s <= Math.min(r.to ?? Infinity, l.curve.length / k - 2) * k; s += r.every * k) {
        const p = pointAt(l.curve, s, scratchPt);
        for (const sd of [side, (-side) as 1 | -1]) {
          const lat = sd * (l.half + 1.6 * k);
          if (tryProp(r.kit, p.x + p.nx * lat, p.z + p.nz * lat, propRng() * 6.28, 'canopy', undefined)) { side = (-sd) as 1 | -1; break; }
        }
      }
    }
    /**
     * A panel goes flat on the wall face: heading of the wall, 0.02 m off the collider face, base on the ground in front, and only where that ground is level
     * terrace or lane within the whole span and the wall is tall enough to carry it. A face looking at a slope gets a clump of bushes at half the chance.
     */
    const flushPanel = (w: Placed, kit: string, bushes?: LineRules['slopeBushes']) => {
      const c = meta[w.kit].cols[0], face = (c[2] + c[5] / 2) * w.scale, sn = Math.sin(w.rotY), cs = Math.cos(w.rotY);
      const front = (lx: number, d: number): [number, number] => [w.x + cs * lx + sn * (face + d), w.z - sn * lx + cs * (face + d)];
      const pts = [-0.8, 0, 0.8].map((lx) => front(lx, 0.4 * k)), hs = pts.map(([x, z]) => terrain.groundHeight(x, z));
      const level = pts.every(([x, z]) => { const kd = terrain.kind(x, z); return kd === 'terrace' || kd === 'lane'; }) && Math.max(...hs) - Math.min(...hs) <= 0.1;
      if (level) {
        const by = Math.max(Math.min(...hs), w.y); // a base within 0.05 m under the wall foot sits on the foot
        if (Math.min(...hs) < w.y - 0.05 || by + meta[kit].h * k > w.y + meta[w.kit].h * w.scale + 0.05) return; // the wall is too low to carry it, or hangs above the ground
        const off = face + 0.02 * k, px = w.x + sn * off, pz = w.z + cs * off;
        if (DECOR && !decorFits(kit, px, by, pz, w.rotY, k)) { bump(decorStats.rejected, kit); return; }
        addPlaced(kit, px, pz, w.rotY, 'attach', by);
        return;
      }
      if (!bushes || terrain.kind(pts[1][0], pts[1][1]) !== 'hill' || propRng() >= 0.5) return;
      const n = Math.round(bushes.clump[0] + propRng() * (bushes.clump[1] - bushes.clump[0]));
      const [mx, mz] = front(0, 1.6 * k);
      for (let i = 0; i < n; i++) tryProp(bushes.kits[Math.floor(propRng() * bushes.kits.length)], mx + (propRng() - 0.5) * 1.8 * k, mz + (propRng() - 0.5) * 1.8 * k, propRng() * 6.28, 'slope', undefined, true, undefined, false, 0.1);
    };
    for (const w of [...placed]) {
      if (w.tag !== 'wall' || !(rules.ivyChance && propRng() < rules.ivyChance)) continue;
      if (rules.panelMode === 'flush') { flushPanel(w, rules.wallPanel ?? 'ivy_panel', rules.slopeBushes); continue; }
      const off = (meta[w.kit].fp[1] / 2 + 0.03) * k;
      addPlaced(rules.wallPanel ?? 'ivy_panel', w.x + Math.sin(w.rotY) * off, w.z + Math.cos(w.rotY) * off, w.rotY, 'attach', w.y + 0.2 * k);
    }
  }

  // trees and bushes on the open grass, away from lanes and squares
  {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of island) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const open = (x: number, z: number, gap: number) => {
      for (let i = 0; i < cx.length; i++) if (Math.hypot(cx[i] - x, cz[i] - z) < ch[i] + gap) return false;
      for (const d of discs) if (Math.hypot(d.x - x, d.z - z) < d.r + gap) return false;
      return true;
    };
    for (const [n, kits, gap] of [[layout.meadow.trees, layout.meadow.treeKits ?? ['tree_round', 'tree_pine'], 7], [layout.meadow.bushes, layout.meadow.bushKits ?? ['bush'], 5]] as const) {
      let put = 0;
      for (let tries = 0; put < n && tries < n * 30; tries++) {
        const x = x0 + propRng() * (x1 - x0), z = z0 + propRng() * (z1 - z0);
        if (!open(x, z, gap * k)) continue;
        if (tryProp(kits[Math.floor(propRng() * kits.length)], x, z, propRng() * 6.28, 'meadow', undefined, true)) put++;
      }
    }
  }

  // door-step props and facade attachments, house by house
  const rnd = (v: number | [number, number]) => (typeof v === 'number' ? v : v[0] + propRng() * (v[1] - v[0]));
  for (const h of [...placed]) {
    if (h.tag !== 'row' && h.tag !== 'cap') continue;
    const w = width(h.kit, k), fz = frontZ(h.kit, meta) * k, cos = Math.cos(h.rotY), sin = Math.sin(h.rotY);
    const world2 = (lx: number, lz: number): [number, number] => [h.x + lx * cos + lz * sin, h.z - lx * sin + lz * cos];
    for (const r of layout.doorRules) {
      if (r.minWidth && w < r.minWidth * k) continue;
      if (propRng() > r.chance) continue;
      const [x, z] = world2(rnd(r.x) * k, fz + r.out * k);
      tryProp(r.kit, x, z, r.rot === 'along' ? h.rotY + Math.PI / 2 : h.rotY, 'doorstep');
    }
    for (const r of layout.attachRules) {
      if (r.only && !h.kit.includes(r.only)) continue;
      if (propRng() > r.chance) continue;
      if (r.slot && layout.facadeSlots) { // one of the house model's mounting slots, starting at a random one and trying the others in turn
        const list = layout.facadeSlots[h.kit]?.[r.slot] ?? [];
        if (!list.length) continue;
        const from = Math.floor(propRng() * list.length);
        const fits = list.some((_, i) => {
          const [sx, sy] = list[(from + i) % list.length], [x, z] = world2(sx * k, fz - 0.05 * k), y = h.y + sy * k;
          if (DECOR && (Math.abs(sx) + meta[r.kit].fp[0] / 2 > w / (2 * k) - 0.05 || !decorFits(r.kit, x, y, z, h.rotY, k))) return false;
          addPlaced(r.kit, x, z, h.rotY, 'attach', y);
          return true;
        });
        if (!fits) bump(decorStats.rejected, r.kit);
        continue;
      }
      const lx = rnd(r.x);
      if (Math.abs(lx) * k > w / 2 - 0.25 * k) continue;
      const yy = h.y + r.y * k;
      // with the decor pass on, the piece stays inside its facade and tries the next spots along the wall when it would run through something
      const put = (l: number): boolean => {
        const [x, z] = world2(l * k, fz - 0.05 * k);
        if (DECOR && (Math.abs(l) + meta[r.kit].fp[0] / 2 > w / (2 * k) - 0.05 || !decorFits(r.kit, x, yy, z, h.rotY, k))) return false;
        addPlaced(r.kit, x, z, h.rotY, 'attach', yy);
        return true;
      };
      if (put(lx) || !DECOR) continue;
      if (![0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2].some((d) => put(lx + d) && (bump(decorStats.shifted, r.kit), true))) bump(decorStats.rejected, r.kit);
    }
  }

  // ---- 6. spawn, library door ----
  let door = { x: layout.spawn.x * k, z: layout.spawn.z * k };
  let exit = { x: door.x, z: door.z, yaw: Math.PI };
  if (library) {
    const m = meta[library.kit].marker ?? [0, 0, 7];
    const lc = Math.cos(library.rotY), ls = Math.sin(library.rotY);
    door = { x: library.x + m[0] * k * lc + m[2] * k * ls, z: library.z - m[0] * k * ls + m[2] * k * lc };
    exit = { x: door.x + ls * 2.2 * k, z: door.z + lc * 2.2 * k, yaw: library.rotY };
  }

  return {
    layout, scale: k, placed, colliders, world, lanes, plaza, forecourts, terrain, island, walkable, reserve,
    spawn: { x: layout.spawn.x * k, z: layout.spawn.z * k, yaw: Math.PI }, door, exit, skipped, decor: DECOR ? decorStats : undefined,
  };
}

void backZ;
