import { describe, expect, it } from 'vitest';
import { CAMERA_GROUND_CLEAR, PLAYER_RADIUS } from '../../config';
import { HILLTEST_LAYOUT } from '../layouts/hilltest';
import type { TownLayout } from '../layouts/types';
import { solveCamera } from '../town/camera';
import { generateTown } from '../town/generate';
import { validateTown } from '../town/validate';
import { auditTerrain } from './audit';
import { moveOnGround } from './walk';

const town = (patch: Partial<TownLayout>) => generateTown({ ...HILLTEST_LAYOUT, ...patch }, 1);

describe('hilltest island', () => {
  const t = generateTown(HILLTEST_LAYOUT, 1);
  it('passes the layout validator: everything reachable, nothing walkable below water, terrace edges closed', () => {
    const r = validateTown(t);
    expect(r.errors).toEqual([]);
    expect(auditTerrain(t).errors).toEqual([]);
  });
  it('is not flat, and puts buildings at different heights', () => {
    expect(t.terrain.flat).toBe(false);
    const ys = new Set(t.placed.filter((p) => p.kit.startsWith('house')).map((p) => Math.round(p.y * 10)));
    expect(ys.size).toBeGreaterThanOrEqual(2);
  });
  it('has the specified shape: 4 flights of 10 steps of 0.18 m down to a quay at y = 0', () => {
    const flights = t.terrain.stairs.filter((s) => s.def.steps === 10);
    expect(flights).toHaveLength(4);
    for (const f of flights) expect(f.def.y1 - f.def.y0).toBeCloseTo(1.8, 9);
    expect(t.terrain.groundHeight(40.5, 12)).toBe(0);
    expect(t.terrain.terraces.map((x) => x.def.id)).toEqual(expect.arrayContaining(['t1', 't2', 't3', 't4', 'quay', 'platform', 'lookout']));
  });
  it('the steep bank beside the second terrace is unwalkable', () => {
    let steep = 0;
    for (let z = -6; z <= -1; z += 0.25) if (t.terrain.slope(-14.5, z) > Math.tan((35 * Math.PI) / 180)) steep++;
    expect(steep).toBeGreaterThan(3);
    const p = { x: -14.5, z: 8 };
    for (let i = 0; i < 300; i++) moveOnGround(t.world, t.terrain, p, 0, -0.1, PLAYER_RADIUS);
    expect(p.z).toBeGreaterThan(-2.2); // stopped at the edge of the flat terrace
  });
  it('the camera never goes under the ground or into a building along the route (200 samples)', () => {
    const out = { dist: 0, pitch: 0 };
    let worst = Infinity, n = 0;
    for (let i = 0; i < 200; i++) {
      const x = -40 + (82 * i) / 199, z = 12, y = t.terrain.groundHeight(x, z);
      for (const yaw of [-Math.PI / 2, Math.PI / 2, (i * 2.399) % (2 * Math.PI)]) {
        for (const pitch of [0.15, 0.42, 0.9]) {
          solveCamera(t.world, x, y + 1, z, yaw, pitch, 7, 2.2, out, t.terrain);
          const cx = x + Math.sin(yaw) * Math.cos(out.pitch) * out.dist, cy = y + 1 + Math.sin(out.pitch) * out.dist, cz = z + Math.cos(yaw) * Math.cos(out.pitch) * out.dist;
          worst = Math.min(worst, cy - t.terrain.groundHeight(cx, cz)); n++;
          for (const o of t.world.all()) {
            const lx = (cx - o.cx) * o.cos - (cz - o.cz) * o.sin, lz = (cx - o.cx) * o.sin + (cz - o.cz) * o.cos;
            expect(Math.abs(lx) <= o.hx && Math.abs(lz) <= o.hz && cy >= o.y0 && cy <= o.y1).toBe(false);
          }
        }
      }
    }
    expect(n).toBe(1800); expect(worst).toBeGreaterThanOrEqual(CAMERA_GROUND_CLEAR - 0.03);
  });
});

describe('a deliberately broken layout fails', () => {
  it('stairs whose rise does not match steps x rise per step', () => {
    const terrain = { ...HILLTEST_LAYOUT.terrain!, stairs: HILLTEST_LAYOUT.terrain!.stairs!.map((s) => (s.id === 's2' ? { ...s, y1: s.y1 + 0.3 } : s)) };
    expect(auditTerrain(town({ terrain })).errors.join('\n')).toMatch(/stairs s2/);
  });
  it('a plateau closed by cliffs with a spot on it is unreachable', () => {
    const terrain = { ...HILLTEST_LAYOUT.terrain!, terraces: [...HILLTEST_LAYOUT.terrain!.terraces!, { id: 'pillar', y: 5, shape: { rect: { x: 30, z: -30, hx: 4, hz: 4 } } }] };
    const e = auditTerrain(town({ terrain, mustReach: [...HILLTEST_LAYOUT.mustReach, { id: 'pillar-top', x: 30, z: -30 }] })).errors.join('\n');
    expect(e).toMatch(/unreachable pillar-top/);
  });
  it('a special spot in the sea is unreachable', () => {
    const e = auditTerrain(town({ mustReach: [...HILLTEST_LAYOUT.mustReach, { id: 'buoy', x: 62, z: 40 }] })).errors.join('\n');
    expect(e).toMatch(/unreachable buoy/);
  });
  it('a cliff terrace that sits flush with the ground around it has an open edge', () => {
    const terrain = { ...HILLTEST_LAYOUT.terrain!, terraces: [...HILLTEST_LAYOUT.terrain!.terraces!, { id: 'flush', y: HILLTEST_LAYOUT.terrain ? 0.1 + generateTown(HILLTEST_LAYOUT, 1).terrain.groundHeight(40, -30) : 0, shape: { rect: { x: 40, z: -30, hx: 3, hz: 3 } } }] };
    expect(auditTerrain(town({ terrain })).errors.join('\n')).toMatch(/terrace flush/);
  });
});
