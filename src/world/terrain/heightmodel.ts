import { STAIRS_DEFAULT, STAIR_SHOULDER } from '../../config';
import { nearestOnCurve, type Curve } from '../town/lanes';
import { mulberry32 } from '../town/rng';
import { makePchip } from './pchip';
import { distOutside, shapeBounds, type Bounds2 } from './shapes';
import type { CompiledStairs, CompiledTerrace, FeatureKind, HillDef, Sample, Terrain, TerrainDef } from './spec';

/** Width of a 'cliff' edge: the drop happens over this many meters (near-vertical, but still a continuous function). */
export const CLIFF_WIDTH = 0.3;
/** Outside the island outline the ground falls to COAST_FLOOR over COAST_WIDTH meters. */
export const COAST_WIDTH = 1.5;
export const COAST_FLOOR = -3;
const GRAD_EPS = 0.05;
const HILL_CUTOFF = 9; // squared gaussian exponent beyond which a hill adds nothing measurable (e^-9 ~ 1e-4)

const rad = (d: number) => (d * Math.PI) / 180;
const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface TerrainContext {
  /** lanes (curves in world meters) that lane profiles refer to */
  lanes: { id: string; curve: Curve; half: number }[];
  /** island outline; outside it (and away from the walkable boxes) the ground falls into the sea */
  island?: [number, number][];
  walkable?: { x: number; z: number; hx: number; hz: number; rotDeg?: number }[];
}

const FLAT_SAMPLE: Sample = { y: 0, kind: 'base', id: '' };
const flatBounds = { x0: -1e6, z0: -1e6, x1: 1e6, z1: 1e6 };

/** Shared terrain of every layout that has no `terrain` section: y = 0 everywhere. */
export const FLAT_TERRAIN: Terrain = {
  flat: true, bounds: flatBounds, maxY: 0, hot: [], stairs: [], terraces: [], def: null,
  groundHeight: () => 0,
  kind: () => 'base',
  sample: (_x, _z, out = { ...FLAT_SAMPLE }) => { out.y = 0; out.kind = 'base'; out.id = ''; return out; },
  gradient: (_x, _z, out = { x: 0, z: 0 }) => { out.x = 0; out.z = 0; return out; },
  slope: () => 0,
  normal: (_x, _z, out = { x: 0, y: 1, z: 0 }) => { out.x = 0; out.y = 1; out.z = 0; return out; },
  onStairs: () => false,
};

interface HillC { x: number; z: number; h: number; irx: number; irz: number; c: number; s: number; reach: number }
interface ProfC { id: string; curve: Curve; half: number; shoulder: number; f: (s: number) => number; box: Bounds2 }
interface TerrC { def: CompiledTerrace['def']; width: number; box: Bounds2 }
interface StairC { c: CompiledStairs; cos: number; sin: number; box: Bounds2 }

function compileHill(h: HillDef): HillC {
  const rz = h.rz ?? h.rx, a = rad(h.rotDeg ?? 0);
  const reach = 3 * Math.max(h.rx, rz);
  return { x: h.x, z: h.z, h: h.h, irx: 1 / h.rx, irz: 1 / rz, c: Math.cos(a), s: Math.sin(a), reach };
}

export function buildTerrain(def: TerrainDef | undefined, ctx: TerrainContext): Terrain {
  if (!def) return FLAT_TERRAIN;
  const baseY = def.baseY ?? 0;

  const hillDefs: HillDef[] = [...(def.hills ?? [])];
  if (def.hillSeed) {
    const s = def.hillSeed, rng = mulberry32(s.seed);
    for (let i = 0; i < s.count; i++) {
      const r = s.radius[0] + rng() * (s.radius[1] - s.radius[0]);
      const ridge = rng() < (s.ridgeChance ?? 0);
      hillDefs.push({
        x: s.area.x0 + rng() * (s.area.x1 - s.area.x0), z: s.area.z0 + rng() * (s.area.z1 - s.area.z0),
        h: s.height[0] + rng() * (s.height[1] - s.height[0]), rx: r, rz: ridge ? r * 3.5 : r, rotDeg: rng() * 180,
      });
    }
  }
  const hills = hillDefs.map(compileHill);

  const profs: ProfC[] = (def.laneProfiles ?? []).map((p) => {
    const lane = ctx.lanes.find((l) => l.id === p.lane);
    if (!lane) throw new Error(`terrain: lane profile refers to unknown lane "${p.lane}"`);
    const shoulder = p.shoulder ?? 2.5;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < lane.curve.xs.length; i++) { x0 = Math.min(x0, lane.curve.xs[i]); x1 = Math.max(x1, lane.curve.xs[i]); z0 = Math.min(z0, lane.curve.zs[i]); z1 = Math.max(z1, lane.curve.zs[i]); }
    const pad = lane.half + shoulder;
    return { id: p.lane, curve: lane.curve, half: lane.half, shoulder, f: makePchip(p.points), box: { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad } };
  });

  const terr: TerrC[] = (def.terraces ?? []).map((t) => {
    const width = t.edge === 'slope' ? (t.slope ?? 3) : CLIFF_WIDTH;
    return { def: t, width, box: shapeBounds(t.shape, width) };
  });

  const stairs: StairC[] = (def.stairs ?? []).map((d) => {
    const rise = d.rise ?? STAIRS_DEFAULT.rise, tread = d.tread ?? STAIRS_DEFAULT.tread, a = rad(d.dirDeg);
    const dx = Math.cos(a), dz = Math.sin(a), length = d.steps * tread;
    const ex = [d.x, d.x + dx * length], ez = [d.z, d.z + dz * length], hw = d.width / 2;
    return {
      c: { def: d, rise, tread, length, dx, dz }, cos: dx, sin: dz,
      box: { x0: Math.min(...ex) - hw - STAIR_SHOULDER, x1: Math.max(...ex) + hw + STAIR_SHOULDER, z0: Math.min(...ez) - hw - STAIR_SHOULDER, z1: Math.max(...ez) + hw + STAIR_SHOULDER },
    };
  });

  const island = ctx.island, walk = ctx.walkable ?? [];
  const walkShapes = walk.map((w) => ({ rect: { x: w.x, z: w.z, hx: w.hx, hz: w.hz, rotDeg: w.rotDeg } }));
  const poly = island ? { poly: island } : null;

  let maxY = baseY + hills.reduce((a, h) => a + Math.max(0, h.h), 0);
  for (const p of profs) maxY = Math.max(maxY, ...def.laneProfiles!.find((q) => q.lane === p.id)!.points.map((q) => q.y));
  for (const t of terr) maxY = Math.max(maxY, t.def.y);
  for (const s of stairs) maxY = Math.max(maxY, s.c.def.y0, s.c.def.y1);

  const bounds: Terrain['bounds'] = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  if (island) for (const [x, z] of island) { bounds.x0 = Math.min(bounds.x0, x); bounds.x1 = Math.max(bounds.x1, x); bounds.z0 = Math.min(bounds.z0, z); bounds.z1 = Math.max(bounds.z1, z); }
  for (const w of walkShapes) { const b = shapeBounds(w); bounds.x0 = Math.min(bounds.x0, b.x0); bounds.x1 = Math.max(bounds.x1, b.x1); bounds.z0 = Math.min(bounds.z0, b.z0); bounds.z1 = Math.max(bounds.z1, b.z1); }
  if (!isFinite(bounds.x0)) Object.assign(bounds, { x0: -100, z0: -100, x1: 100, z1: 100 });

  const stairAt = (x: number, z: number): StairC | null => {
    for (const s of stairs) {
      if (x < s.box.x0 || x > s.box.x1 || z < s.box.z0 || z > s.box.z1) continue;
      const rx = x - s.c.def.x, rz = z - s.c.def.z;
      const u = rx * s.cos + rz * s.sin, v = -rx * s.sin + rz * s.cos;
      if (u >= 0 && u <= s.c.length && Math.abs(v) <= s.c.def.width / 2) return s;
    }
    return null;
  };
  /** Beside a flight the ground does not blend softly into the ramp: it is cut as a near-vertical face within STAIR_SHOULDER. */
  const shoulderCut = (x: number, z: number, y: number): number => {
    for (const s of stairs) {
      if (x < s.box.x0 || x > s.box.x1 || z < s.box.z0 || z > s.box.z1) continue;
      const rx = x - s.c.def.x, rz = z - s.c.def.z;
      const u = rx * s.cos + rz * s.sin, v = Math.abs(-rx * s.sin + rz * s.cos) - s.c.def.width / 2;
      if (u < 0 || u > s.c.length || v <= 0 || v >= STAIR_SHOULDER) continue;
      return lerp(lerp(s.c.def.y0, s.c.def.y1, u / s.c.length), y, v / STAIR_SHOULDER);
    }
    return y;
  };

  const sample = (x: number, z: number, out: Sample = { y: 0, kind: 'base', id: '' }): Sample => {
    // base + hills
    let y = baseY, kind: FeatureKind = 'base', id = '', lift = 0;
    for (const h of hills) {
      const dx = x - h.x, dz = z - h.z;
      if (dx > h.reach || dx < -h.reach || dz > h.reach || dz < -h.reach) continue;
      const a = (dx * h.c - dz * h.s) * h.irx, b = (dx * h.s + dz * h.c) * h.irz, e = a * a + b * b;
      if (e > HILL_CUTOFF) continue;
      lift += h.h * Math.exp(-e);
    }
    y += lift;
    if (Math.abs(lift) > 0.05) kind = 'hill';
    // lane profiles: flat across the width, blending into the terrain over the shoulder
    let best: ProfC | null = null, bestD = Infinity, bestS = 0;
    for (const p of profs) {
      if (x < p.box.x0 || x > p.box.x1 || z < p.box.z0 || z > p.box.z1) continue;
      const n = nearestOnCurve(p.curve, x, z);
      if (n.dist < p.half + p.shoulder && n.dist < bestD) { best = p; bestD = n.dist; bestS = n.s; }
    }
    if (best) {
      const ly = best.f(bestS);
      y = bestD <= best.half ? ly : lerp(ly, y, smooth((bestD - best.half) / best.shoulder));
      kind = 'lane'; id = best.id;
    }
    // terraces
    let bt: TerrC | null = null, btD = Infinity;
    for (const t of terr) {
      if (x < t.box.x0 || x > t.box.x1 || z < t.box.z0 || z > t.box.z1) continue;
      const d = distOutside(t.def.shape, x, z);
      if (d < t.width && d <= btD) { bt = t; btD = d; } // ties: the later terrace wins (a platform on a terrace)
    }
    if (bt) {
      const w = btD / bt.width;
      y = lerp(bt.def.y, y, bt.def.edge === 'slope' ? smooth(w) : w);
      kind = 'terrace'; id = bt.def.id;
    }
    // stairs win over everything
    const st = stairAt(x, z);
    if (st) {
      const rx = x - st.c.def.x, rz = z - st.c.def.z;
      y = lerp(st.c.def.y0, st.c.def.y1, (rx * st.cos + rz * st.sin) / st.c.length);
      kind = 'stairs'; id = st.c.def.id;
    }
    if (!st && stairs.length) y = shoulderCut(x, z, y);
    // the coast: land outside the outline (except the pier) falls into the sea
    if (poly && !st) {
      const out2 = distOutside(poly, x, z);
      if (out2 > 0 && !walkShapes.some((w) => distOutside(w, x, z) === 0)) y = lerp(y, Math.min(y, COAST_FLOOR), smooth(out2 / COAST_WIDTH));
    }
    out.y = y; out.kind = kind; out.id = id;
    return out;
  };

  const scratch: Sample = { y: 0, kind: 'base', id: '' };
  const groundHeight = (x: number, z: number) => sample(x, z, scratch).y;
  const gradient = (x: number, z: number, out = { x: 0, z: 0 }) => {
    const st = stairAt(x, z);
    if (st) { const g = (st.c.def.y1 - st.c.def.y0) / st.c.length; out.x = st.cos * g; out.z = st.sin * g; return out; }
    const e = GRAD_EPS;
    out.x = (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e);
    out.z = (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e);
    return out;
  };
  const g2 = { x: 0, z: 0 };
  return {
    flat: false, bounds, maxY, def,
    hot: [...stairs.map((s) => s.box), ...profs.map((p) => p.box), ...terr.map((x) => x.box)],
    stairs: stairs.map((s) => s.c), terraces: terr.map((t) => ({ def: t.def })),
    groundHeight, sample,
    kind: (x, z) => sample(x, z, scratch).kind,
    gradient,
    slope: (x, z) => { gradient(x, z, g2); return Math.hypot(g2.x, g2.z); },
    normal: (x, z, out = { x: 0, y: 1, z: 0 }) => {
      gradient(x, z, g2); const l = Math.hypot(g2.x, 1);
      out.x = -g2.x / l; out.y = 1 / l; out.z = -g2.z / l; return out;
    },
    onStairs: (x, z) => stairAt(x, z) !== null,
  };
}
