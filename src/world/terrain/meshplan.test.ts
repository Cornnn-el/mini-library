import { describe, expect, it } from 'vitest';
import { TERRAIN_MESH } from '../../config';
import { HILLTEST_LAYOUT } from '../layouts/hilltest';
import { generateTown } from '../town/generate';
import { buildTerrain, FLAT_TERRAIN } from './heightmodel';
import { buildChunk, planChunks, totalTriangles } from './meshplan';

describe('planChunks', () => {
  it('flat terrain needs no chunks', () => { expect(planChunks(FLAT_TERRAIN)).toEqual([]); });
  const t = buildTerrain({ baseY: 2, terraces: [{ id: 'T', y: 4, shape: { rect: { x: 0, z: 0, hx: 4, hz: 4 } } }], stairs: [{ id: 's', x: 20, z: 0, dirDeg: 180, width: 2, steps: 10, y0: 2, y1: 3.8 }] },
    { lanes: [], island: [[-40, -40], [40, -40], [40, 40], [-40, 40]] });
  const plan = planChunks(t);
  it('covers the island with aligned chunks, fine cells only near features or relief', () => {
    expect(plan.length).toBeGreaterThan(20);
    for (const c of plan) { expect(Math.abs(c.x0 % TERRAIN_MESH.chunk)).toBe(0); expect(c.x1 - c.x0).toBe(TERRAIN_MESH.chunk); }
    const at = (x: number, z: number) => plan.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1)!;
    expect(at(0, 0).res).toBe(TERRAIN_MESH.fine); // terrace edge
    expect(at(18, 0).res).toBe(TERRAIN_MESH.fine); // stairs
    expect(at(-30, 30).res).toBe(TERRAIN_MESH.coarse); // plain ground
  });
  it('stays within the triangle budget, demoting the calmest fine chunks first', () => {
    const tight = planChunks(t, { maxTriangles: 24000 });
    expect(totalTriangles(tight)).toBeLessThanOrEqual(24000);
    expect(tight.filter((c) => c.res === TERRAIN_MESH.fine).length).toBeLessThan(plan.filter((c) => c.res === TERRAIN_MESH.fine).length);
    expect(totalTriangles(plan)).toBeLessThanOrEqual(TERRAIN_MESH.maxTriangles);
  });
  it('the hilltest island fits the default budget', () => {
    const town = generateTown(HILLTEST_LAYOUT, 1);
    expect(totalTriangles(planChunks(town.terrain))).toBeLessThanOrEqual(TERRAIN_MESH.maxTriangles);
  });
});

describe('buildChunk', () => {
  const t = buildTerrain({ baseY: 1, hills: [{ x: 8, z: 8, h: 3, rx: 5 }] }, { lanes: [], island: [[-40, -40], [40, -40], [40, 40], [-40, 40]] });
  const c = planChunks(t).find((p) => p.x0 === 0 && p.z0 === 0)!;
  const g = buildChunk(t, c);
  it('vertex heights are the ground height, indices are valid and counted', () => {
    expect(g.positions.length % 3).toBe(0);
    for (let i = 0; i < g.positions.length; i += 3) {
      const x = g.positions[i], y = g.positions[i + 1], z = g.positions[i + 2];
      if (y > -50) expect(Math.abs(y - t.groundHeight(x, z))).toBeLessThan(1e-4 + (g.skirtVertex(i / 3) ? TERRAIN_MESH.skirt + 1e-3 : 0));
    }
    const nv = g.positions.length / 3;
    for (const i of g.indices) expect(i).toBeLessThan(nv);
    expect(g.indices.length / 3).toBe(c.tris + g.skirtTriangles);
  });
  it('normals are unit length and point up on gentle ground', () => {
    for (let i = 0; i < g.normals.length; i += 3) expect(Math.hypot(g.normals[i], g.normals[i + 1], g.normals[i + 2])).toBeCloseTo(1, 4);
    let up = 0; for (let i = 1; i < g.normals.length; i += 3) if (g.normals[i] > 0.7) up++;
    expect(up).toBeGreaterThan(g.normals.length / 3 / 2);
  });
  it('a cliff edge stays a steep band, never a smeared gentle slope', () => {
    const cl = buildTerrain({ terraces: [{ id: 'T', y: 3, shape: { rect: { x: 8, z: 8, hx: 4, hz: 4 } } }] }, { lanes: [], island: [[-40, -40], [40, -40], [40, 40], [-40, 40]] });
    const chunk = buildChunk(cl, planChunks(cl).find((p) => p.x0 === 0 && p.z0 === 0)!);
    let steep = 0, flatTop = 0;
    for (let i = 0; i < chunk.normals.length; i += 3) { const ny = chunk.normals[i + 1]; if (ny < 0.5) steep++; if (ny > 0.99 && chunk.positions[i + 1] > 2.9) flatTop++; }
    expect(steep).toBeGreaterThan(0); expect(flatTop).toBeGreaterThan(20);
  });
});
