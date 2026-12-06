import { describe, expect, it } from 'vitest';
import { ROAD_MAX_SLOPE_DEG, TERRAIN_MESH } from '../../config';
import { HILLTEST_LAYOUT } from '../layouts/hilltest';
import { generateTown } from '../town/generate';
import { buildChunk, planChunks } from './meshplan';
import { ROAD_WEIGHT_GLSL, roadWeight } from './roadslope';

const ny = (deg: number) => Math.cos((deg * Math.PI) / 180);

describe('road material on slopes', () => {
  it('is full on flat ground and gone at ROAD_MAX_SLOPE_DEG', () => {
    expect(roadWeight(1)).toBe(1);
    expect(roadWeight(ny(ROAD_MAX_SLOPE_DEG))).toBe(0);
    expect(roadWeight(ny(ROAD_MAX_SLOPE_DEG + 0.1))).toBe(0);
    expect(roadWeight(ny(60))).toBe(0);
  });
  it('fades monotonically between', () => {
    let prev = 1;
    for (let d = 0; d <= 40; d += 0.5) { const w = roadWeight(ny(d)); expect(w).toBeLessThanOrEqual(prev + 1e-12); prev = w; }
  });
  it('the shader uses the same constants', () => {
    expect(ROAD_WEIGHT_GLSL).toContain(ny(ROAD_MAX_SLOPE_DEG).toFixed(6));
  });
  it('no vertex of the hilltest ground steeper than the limit gets any road weight', () => {
    const town = generateTown(HILLTEST_LAYOUT, 1);
    let steep = 0;
    for (const c of planChunks(town.terrain)) {
      const g = buildChunk(town.terrain, c);
      for (let i = 1; i < g.normals.length; i += 3) {
        if (g.normals[i] < ny(ROAD_MAX_SLOPE_DEG)) { steep++; expect(roadWeight(g.normals[i])).toBe(0); }
      }
    }
    expect(steep).toBeGreaterThan(50); // the test island does have steep ground
    void TERRAIN_MESH;
  });
});
