import { describe, expect, it } from 'vitest';
import { buildCurve } from '../town/lanes';
import { buildTerrain, FLAT_TERRAIN } from './heightmodel';
import type { TerrainDef } from './spec';

const lane = (id: string, pts: [number, number][], width = 4) => ({ id, curve: buildCurve({ points: pts }, 1), half: width / 2 });

describe('flat terrain (layouts without a terrain section)', () => {
  it('is exactly y = 0 everywhere and says so', () => {
    const t = buildTerrain(undefined, { lanes: [] });
    expect(t).toBe(FLAT_TERRAIN); expect(t.flat).toBe(true);
    for (const [x, z] of [[0, 0], [-40, 33], [200, -9]]) {
      expect(Object.is(t.groundHeight(x, z), 0)).toBe(true); expect(t.kind(x, z)).toBe('base'); expect(t.slope(x, z)).toBe(0);
    }
    expect(t.normal(1, 2)).toEqual({ x: 0, y: 1, z: 0 });
  });
});

describe('base and hills', () => {
  it('baseY alone is a plane', () => {
    const t = buildTerrain({ baseY: 2.5 }, { lanes: [] });
    expect(t.flat).toBe(false); expect(t.groundHeight(10, -4)).toBe(2.5); expect(t.kind(10, -4)).toBe('base');
  });
  it('a gaussian hill peaks at h and fades out; ridges are long along z', () => {
    const t = buildTerrain({ hills: [{ x: 0, z: 0, h: 6, rx: 5 }, { x: 40, z: 0, h: 3, rx: 2, rz: 20 }] }, { lanes: [] });
    expect(t.groundHeight(0, 0)).toBeCloseTo(6, 9); expect(t.groundHeight(0, 5)).toBeCloseTo(6 * Math.exp(-1), 9);
    expect(t.groundHeight(40, 15)).toBeGreaterThan(t.groundHeight(45, 0)); // ridge: far along z still high, a few m across is not
    expect(t.kind(0, 0)).toBe('hill'); expect(t.kind(100, 100)).toBe('base');
  });
  it('seeded hills are deterministic and depend on the seed', () => {
    const mk = (seed: number): TerrainDef => ({ hillSeed: { seed, count: 6, area: { x0: -50, z0: -50, x1: 50, z1: 50 }, height: [2, 5], radius: [4, 9], ridgeChance: 0.3 } });
    const a = buildTerrain(mk(7), { lanes: [] }), b = buildTerrain(mk(7), { lanes: [] }), c = buildTerrain(mk(8), { lanes: [] });
    let diff = 0, any = 0;
    for (let x = -50; x <= 50; x += 7) for (let z = -50; z <= 50; z += 7) {
      expect(a.groundHeight(x, z)).toBe(b.groundHeight(x, z));
      if (a.groundHeight(x, z) !== c.groundHeight(x, z)) diff++;
      if (a.groundHeight(x, z) > 0.5) any++;
    }
    expect(diff).toBeGreaterThan(5); expect(any).toBeGreaterThan(3);
  });
});

describe('lane profile', () => {
  const t = buildTerrain({
    baseY: 0, laneProfiles: [{ lane: 'a', shoulder: 3, points: [{ s: 0, y: 4 }, { s: 10, y: 4 }, { s: 20, y: 2 }, { s: 40, y: 2 }] }],
  }, { lanes: [lane('a', [[0, 0], [40, 0]])] });
  it('follows the control points along the lane and is flat across the width', () => {
    expect(t.groundHeight(5, 0)).toBeCloseTo(4, 6); expect(t.groundHeight(30, 0)).toBeCloseTo(2, 6);
    for (const z of [-1.9, -1, 0, 1, 1.9]) expect(t.groundHeight(5, z)).toBeCloseTo(4, 6); // no cross slope
    const mid = t.groundHeight(15, 0); expect(mid).toBeGreaterThan(2); expect(mid).toBeLessThan(4);
    expect(t.kind(5, 1)).toBe('lane');
  });
  it('blends into the terrain over the shoulder, then is base ground', () => {
    const edge = t.groundHeight(5, 2.01), half = t.groundHeight(5, 3.5), out = t.groundHeight(5, 5.01), far = t.groundHeight(5, 9);
    expect(edge).toBeCloseTo(4, 1); expect(half).toBeGreaterThan(0.5); expect(half).toBeLessThan(3.5); expect(out).toBeCloseTo(0, 2); expect(far).toBe(0);
    expect(t.kind(5, 3.5)).toBe('lane'); expect(t.kind(5, 6)).toBe('base');
  });
  it('an unknown lane id is a loud error', () => {
    expect(() => buildTerrain({ laneProfiles: [{ lane: 'nope', points: [{ s: 0, y: 1 }] }] }, { lanes: [] })).toThrow(/nope/);
  });
});

describe('terraces', () => {
  const cliff = buildTerrain({ baseY: 0, terraces: [{ id: 'T', y: 3, shape: { rect: { x: 0, z: 0, hx: 5, hz: 5 } } }] }, { lanes: [] });
  it('are flat inside and drop almost vertically at a cliff edge', () => {
    expect(cliff.groundHeight(0, 0)).toBe(3); expect(cliff.groundHeight(4.99, 4.99)).toBe(3); expect(cliff.kind(1, 1)).toBe('terrace');
    expect(cliff.groundHeight(5.15, 0)).toBeCloseTo(1.5, 1); expect(cliff.groundHeight(5.5, 0)).toBe(0);
    expect(cliff.slope(5.15, 0)).toBeGreaterThan(5); // near-vertical band
  });
  it('slope edges blend smoothly over the slope width', () => {
    const t = buildTerrain({ terraces: [{ id: 'S', y: 4, edge: 'slope', slope: 4, shape: { disc: { x: 0, z: 0, r: 3 } } }] }, { lanes: [] });
    expect(t.groundHeight(3, 0)).toBe(4); expect(t.groundHeight(5, 0)).toBeCloseTo(2, 6); expect(t.groundHeight(7, 0)).toBe(0);
    expect(t.slope(5, 0)).toBeLessThan(1.6); // smoothstep peak: 1.5 x height / width
  });
});

describe('stairs', () => {
  const def: TerrainDef = { stairs: [{ id: 's', x: 0, z: 0, dirDeg: 0, width: 2, steps: 10, y0: 0, y1: 1.8 }] }; // 3.5 m long, uphill toward +x
  const t = buildTerrain(def, { lanes: [] });
  it('is a smooth ramp: bottom level at the start, top level at the end, half way in the middle', () => {
    expect(t.groundHeight(0, 0)).toBeCloseTo(0, 9); expect(t.groundHeight(3.5, 0)).toBeCloseTo(1.8, 9); expect(t.groundHeight(1.75, 0.5)).toBeCloseTo(0.9, 9);
    expect(t.groundHeight(1.75, -0.99)).toBeCloseTo(0.9, 9); // across the width
    expect(t.kind(1, 0)).toBe('stairs'); expect(t.onStairs(1, 0)).toBe(true); expect(t.onStairs(1, 1.2)).toBe(false); expect(t.onStairs(-0.1, 0)).toBe(false);
  });
  it('slope on the ramp is exactly rise over tread, whatever the direction', () => {
    expect(t.slope(2, 0.3)).toBeCloseTo(0.18 / 0.35, 9);
    const diag = buildTerrain({ stairs: [{ id: 'd', x: 3, z: 4, dirDeg: 135, width: 2, steps: 10, y0: 1, y1: 2.8 }] }, { lanes: [] });
    const dx = Math.cos((135 * Math.PI) / 180), dz = Math.sin((135 * Math.PI) / 180);
    expect(diag.groundHeight(3 + dx * 1.75, 4 + dz * 1.75)).toBeCloseTo(1.9, 9); expect(diag.slope(3 + dx, 4 + dz)).toBeCloseTo(0.18 / 0.35, 9);
    const g = diag.gradient(3 + dx, 4 + dz); expect(g.x).toBeCloseTo(dx * 0.18 / 0.35, 9); expect(g.z).toBeCloseTo(dz * 0.18 / 0.35, 9);
  });
  it('uses the defaults 0.18 / 0.35 and honors custom rise and tread', () => {
    expect(t.stairs[0].rise).toBe(0.18); expect(t.stairs[0].tread).toBe(0.35); expect(t.stairs[0].length).toBeCloseTo(3.5, 9);
    const c = buildTerrain({ stairs: [{ id: 'c', x: 0, z: 0, dirDeg: 0, width: 2, steps: 4, rise: 0.2, tread: 0.5, y0: 0, y1: 0.8 }] }, { lanes: [] });
    expect(c.stairs[0].length).toBe(2); expect(c.groundHeight(1, 0)).toBeCloseTo(0.4, 9);
  });
});

describe('priority: stairs > terraces > lane profiles > hills > base', () => {
  const t = buildTerrain({
    baseY: 0, hills: [{ x: 0, z: 0, h: 10, rx: 40 }],
    laneProfiles: [{ lane: 'a', shoulder: 2, points: [{ s: 0, y: 2 }] }],
    terraces: [{ id: 'T', y: 5, shape: { rect: { x: 10, z: 0, hx: 6, hz: 6 } } }],
    stairs: [{ id: 's', x: 8, z: 0, dirDeg: 0, width: 2, steps: 10, y0: 5, y1: 6.8 }],
  }, { lanes: [lane('a', [[-20, 0], [30, 0]])] });
  it('the stronger feature owns each point', () => {
    expect(t.kind(-15, 12)).toBe('hill'); expect(t.groundHeight(-15, 12)).toBeGreaterThan(5);
    expect(t.kind(-15, 0)).toBe('lane'); expect(t.groundHeight(-15, 0)).toBeCloseTo(2, 6); // lane beats hill
    expect(t.kind(15, 4)).toBe('terrace'); expect(t.groundHeight(15, 4)).toBe(5); // terrace beats lane
    expect(t.kind(9, 0)).toBe('stairs'); expect(t.groundHeight(9, 0)).toBeCloseTo(5 + 1.8 / 3.5, 9); // stairs beat terrace
  });
});

describe('coast', () => {
  const island: [number, number][] = [[-20, -20], [20, -20], [20, 20], [-20, 20]];
  const t = buildTerrain({ baseY: 1 }, { lanes: [], island, walkable: [{ x: 24, z: 0, hx: 4, hz: 1 }] });
  it('keeps the island and the pier, and drops below the water outside', () => {
    expect(t.groundHeight(0, 0)).toBe(1); expect(t.groundHeight(24, 0)).toBe(1);
    expect(t.groundHeight(22, 10)).toBeLessThan(-0.25); expect(t.groundHeight(30, 10)).toBeLessThan(-2);
  });
});
