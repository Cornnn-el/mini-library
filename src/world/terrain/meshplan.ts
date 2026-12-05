import { TERRAIN_MESH } from '../../config';
import type { Terrain, TerrainBounds } from './spec';

/** One square piece of the terrain mesh. Chunks sit on a world grid of `TERRAIN_MESH.chunk` meters so they can be frustum culled alone. */
export interface Chunk { x0: number; z0: number; x1: number; z1: number; res: number; tris: number; hot: boolean; relief: number }

const trisOf = (size: number, res: number) => 2 * (size / res) ** 2;
const skirtTrisOf = (size: number, res: number) => 8 * (size / res);

const hits = (b: TerrainBounds, x0: number, z0: number, x1: number, z1: number, m: number) =>
  b.x0 - m < x1 && b.x1 + m > x0 && b.z0 - m < z1 && b.z1 + m > z0;

/** Triangles of a chunk set, border skirts included. */
export function totalTriangles(chunks: readonly Chunk[]): number {
  let n = 0;
  for (const c of chunks) n += c.tris + skirtTrisOf(c.x1 - c.x0, c.res);
  return n;
}

/**
 * Chooses the chunks and their grid resolution. Chunks near stairs, lanes with profiles and terraces, or with real
 * height variation, get the fine grid; everything else stays coarse. When the budget is exceeded the calmest fine chunks
 * (not near a feature first) drop back to coarse until it fits.
 */
export function planChunks(t: Terrain, opts: { maxTriangles?: number } = {}): Chunk[] {
  if (t.flat) return [];
  const S = TERRAIN_MESH.chunk, max = opts.maxTriangles ?? TERRAIN_MESH.maxTriangles;
  const out: Chunk[] = [];
  const ix0 = Math.floor(t.bounds.x0 / S), ix1 = Math.ceil(t.bounds.x1 / S);
  const iz0 = Math.floor(t.bounds.z0 / S), iz1 = Math.ceil(t.bounds.z1 / S);
  for (let iz = iz0; iz < iz1; iz++) for (let ix = ix0; ix < ix1; ix++) {
    const x0 = ix * S, z0 = iz * S, x1 = x0 + S, z1 = z0 + S;
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k <= 4; k++) for (let j = 0; j <= 4; j++) {
      const y = t.groundHeight(x0 + (S * j) / 4, z0 + (S * k) / 4);
      if (y < lo) lo = y; if (y > hi) hi = y;
    }
    const hot = t.hot.some((b) => hits(b, x0, z0, x1, z1, 1));
    const relief = hi - lo;
    const fine = hot || relief > TERRAIN_MESH.relief;
    const res = fine ? TERRAIN_MESH.fine : TERRAIN_MESH.coarse;
    out.push({ x0, z0, x1, z1, res, tris: trisOf(S, res), hot, relief });
  }
  const order = out.filter((c) => c.res === TERRAIN_MESH.fine).sort((a, b) => (a.hot ? 1e3 : 0) + a.relief - ((b.hot ? 1e3 : 0) + b.relief));
  let total = totalTriangles(out);
  for (const c of order) {
    if (total <= max) break;
    total -= c.tris + skirtTrisOf(S, c.res);
    c.res = TERRAIN_MESH.coarse; c.tris = trisOf(S, c.res);
    total += c.tris + skirtTrisOf(S, c.res);
  }
  return out;
}

export interface ChunkGeometry {
  positions: Float32Array; normals: Float32Array; indices: Uint32Array;
  skirtTriangles: number;
  /** True for the vertices hanging below the chunk border (they hide cracks between chunks of different resolution). */
  skirtVertex(i: number): boolean;
}

/** Builds the mesh data of one chunk. Normals come from the height grid (central differences), so a cliff band reads steep even between vertices. */
export function buildChunk(t: Terrain, c: Chunk): ChunkGeometry {
  const n = Math.round((c.x1 - c.x0) / c.res), w = n + 1, r = c.res;
  const grid = w * w;
  const border: number[] = [];
  for (let k = 0; k < w; k++) for (let j = 0; j < w; j++) if (k === 0 || j === 0 || k === n || j === n) border.push(k * w + j);
  const nv = grid + border.length;
  const positions = new Float32Array(nv * 3), normals = new Float32Array(nv * 3);
  for (let k = 0; k < w; k++) for (let j = 0; j < w; j++) {
    const x = c.x0 + j * r, z = c.z0 + k * r, i = (k * w + j) * 3;
    positions[i] = x; positions[i + 1] = t.groundHeight(x, z); positions[i + 2] = z;
    const dx = (t.groundHeight(x + r, z) - t.groundHeight(x - r, z)) / (2 * r);
    const dz = (t.groundHeight(x, z + r) - t.groundHeight(x, z - r)) / (2 * r);
    const l = Math.hypot(dx, 1, dz);
    normals[i] = -dx / l; normals[i + 1] = 1 / l; normals[i + 2] = -dz / l;
  }
  const skirtAt = new Map<number, number>();
  border.forEach((src, b) => {
    const d = (grid + b) * 3, s = src * 3;
    positions[d] = positions[s]; positions[d + 1] = positions[s + 1] - TERRAIN_MESH.skirt; positions[d + 2] = positions[s + 2];
    normals[d] = normals[s]; normals[d + 1] = normals[s + 1]; normals[d + 2] = normals[s + 2];
    skirtAt.set(src, grid + b);
  });
  const idx: number[] = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
    const a = k * w + j, b = a + 1, d = a + w, e = d + 1;
    idx.push(a, d, b, b, d, e);
  }
  const wall = (p: number, q: number) => { const sp = skirtAt.get(p)!, sq = skirtAt.get(q)!; idx.push(p, sp, q, q, sp, sq); };
  for (let j = 0; j < n; j++) {
    wall(j, j + 1); // z0 edge
    wall(n * w + j + 1, n * w + j); // z1 edge
  }
  for (let k = 0; k < n; k++) {
    wall((k + 1) * w, k * w); // x0 edge
    wall(k * w + n, (k + 1) * w + n); // x1 edge
  }
  return { positions, normals, indices: Uint32Array.from(idx), skirtTriangles: 8 * n, skirtVertex: (i) => i >= grid };
}
