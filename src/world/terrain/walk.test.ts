import { describe, expect, it } from 'vitest';
import { MAX_SLOPE_DEG, SEA_LEVEL, SHORE_BAND, STEP_UP_MAX } from '../../config';
import { CollisionWorld } from '../town/collide';
import { makeObb } from '../town/obb';
import { buildTerrain, FLAT_TERRAIN } from './heightmodel';
import { blockedAt, moveOnGround, moveTerrain, speedFactor } from './walk';

const TAN = Math.tan((MAX_SLOPE_DEG * Math.PI) / 180);
const walk = (t: ReturnType<typeof buildTerrain>, x: number, z: number, dx: number, dz: number, steps = 1) => {
  const p = { x, z };
  for (let i = 0; i < steps; i++) moveTerrain(t, p, dx, dz, 0.45);
  return p;
};

describe('flat terrain', () => {
  it('never blocks and moves exactly like a plain translation', () => {
    const p = walk(FLAT_TERRAIN, 3, 4, 2, -1.5);
    expect(p.x).toBeCloseTo(5, 9); expect(p.z).toBeCloseTo(2.5, 9); expect(blockedAt(FLAT_TERRAIN, 0, 1e5, -1e5)).toBe(false);
  });
});

describe('slopes', () => {
  const t = buildTerrain({ hills: [{ x: 0, z: 0, h: 9, rx: 4 }, { x: 40, z: 0, h: 2, rx: 15 }] }, { lanes: [] });
  it('a gentle hill can be climbed', () => {
    const p = walk(t, 25, 0, 0.1, 0, 120);
    expect(p.x).toBeGreaterThan(36); expect(t.groundHeight(p.x, p.z)).toBeGreaterThan(1.5);
  });
  it('a hill steeper than MAX_SLOPE_DEG stops the player where the slope reaches the limit', () => {
    const p = walk(t, 14, 0, -0.1, 0, 200);
    expect(p.x).toBeGreaterThan(2); // never reached the top
    expect(t.slope(p.x, p.z)).toBeLessThanOrEqual(TAN + 0.05);
    const q = walk(t, 14, 0, -0.1, 0, 400);
    expect(q.x).toBeCloseTo(p.x, 6); // stays stopped
  });
  it('slides along the steep flank instead of sticking', () => {
    const p = { x: 11, z: 0 };
    for (let i = 0; i < 200; i++) moveTerrain(t, p, -0.05, 0.05, 0.45);
    expect(p.z).toBeGreaterThan(3); // the sideways part of the move went on
    expect(t.slope(p.x, p.z)).toBeLessThanOrEqual(TAN + 0.05);
  });
});

describe('cliffs (jump above STEP_UP_MAX in one step)', () => {
  const t = buildTerrain({ terraces: [{ id: 'T', y: 3, shape: { rect: { x: 0, z: 0, hx: 5, hz: 5 } } }] }, { lanes: [] });
  it('walking off the edge is blocked', () => {
    const p = walk(t, 0, 0, 0.1, 0, 120);
    expect(p.x).toBeLessThanOrEqual(5.001); expect(t.groundHeight(p.x, p.z)).toBeCloseTo(3, 6);
  });
  it('slides along the edge when moving diagonally', () => {
    const p = { x: 4, z: 0 };
    for (let i = 0; i < 100; i++) moveTerrain(t, p, 0.05, 0.05, 0.45);
    expect(p.x).toBeLessThanOrEqual(5.001); expect(p.z).toBeGreaterThan(4);
  });
  it('a big single move cannot tunnel through the band', () => {
    const p = { x: 4.5, z: 0 };
    moveTerrain(t, p, 4, 0, 0.45);
    expect(t.groundHeight(p.x, p.z)).toBeCloseTo(3, 6);
  });
  it('a drop of exactly the allowed step is fine', () => {
    const lowStep = buildTerrain({ terraces: [{ id: 'L', y: STEP_UP_MAX * 0.8, edge: 'slope', slope: 2, shape: { rect: { x: 0, z: 0, hx: 3, hz: 3 } } }] }, { lanes: [] });
    const p = walk(lowStep, 0, 0, 0.1, 0, 80);
    expect(p.x).toBeGreaterThan(7);
  });
});

describe('stairs', () => {
  // bottom at x=0 (y 0), top at x=3.5 (y 1.8); base ground 0 on both sides, a 2 m wide ramp
  const t = buildTerrain({
    terraces: [{ id: 'top', y: 1.8, shape: { rect: { x: 7, z: 0, hx: 3.5, hz: 4 } } }],
    stairs: [{ id: 's', x: 0, z: 0, dirDeg: 0, width: 2, steps: 10, y0: 0, y1: 1.8 }],
  }, { lanes: [] });
  it('can be walked up and down although the ramp is steeper than flat ground', () => {
    const p = { x: -2, z: 0 }, ys: number[] = [];
    for (let i = 0; i < 100; i++) { moveTerrain(t, p, 0.1, 0, 0.45); ys.push(t.groundHeight(p.x, p.z)); }
    expect(p.x).toBeGreaterThan(6); expect(t.groundHeight(p.x, p.z)).toBeCloseTo(1.8, 6);
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1] - 1e-9);
    for (let i = 0; i < 100; i++) moveTerrain(t, p, -0.1, 0, 0.45);
    expect(p.x).toBeLessThan(-1); expect(t.groundHeight(p.x, p.z)).toBeCloseTo(0, 6);
  });
  it('steep stairs stay walkable because they are tagged walkable', () => {
    const steep = buildTerrain({ stairs: [{ id: 'x', x: 0, z: 0, dirDeg: 0, width: 2, steps: 8, rise: 0.3, tread: 0.3, y0: 0, y1: 2.4 }] }, { lanes: [] });
    expect(steep.slope(1, 0)).toBeGreaterThan(TAN); expect(blockedAt(steep, steep.groundHeight(1, 0), 1.05, 0)).toBe(false);
    const p = { x: -1, z: 0 };
    for (let i = 0; i < 100; i++) moveTerrain(steep, p, 0.05, 0, 0.45);
    expect(p.x).toBeGreaterThan(2.3); // all the way up (past the top the ground drops again: blocked there)
  });
  it('stepping sideways off the middle of a flight is blocked (the side is a wall)', () => {
    const p = { x: 1.75, z: 0 };
    for (let i = 0; i < 60; i++) moveTerrain(t, p, 0, 0.05, 0.45);
    expect(Math.abs(p.z)).toBeLessThanOrEqual(1.001);
  });
});

describe('water and shore', () => {
  const island: [number, number][] = [[-20, -20], [20, -20], [20, 20], [-20, 20]];
  const t = buildTerrain({ baseY: 1 }, { lanes: [], island });
  it('the player stops before the shore', () => {
    const p = walk(t, 0, 0, 0.1, 0, 400);
    expect(t.groundHeight(p.x, p.z)).toBeGreaterThanOrEqual(SEA_LEVEL + SHORE_BAND);
    expect(p.x).toBeGreaterThan(19); expect(p.x).toBeLessThan(23);
    expect(blockedAt(t, 1, 30, 0)).toBe(true);
  });
});

describe('speed on slopes', () => {
  const t = buildTerrain({ hills: [{ x: 0, z: 0, h: 4, rx: 10 }] }, { lanes: [] });
  it('slower uphill, faster downhill, tiny, 1 on flat ground', () => {
    const up = speedFactor(t, 6, 0, -1, 0), down = speedFactor(t, 6, 0, 1, 0), flat = speedFactor(t, 6, 0, 0, 1);
    expect(up).toBeLessThan(1); expect(down).toBeGreaterThan(1); expect(Math.abs(flat - 1)).toBeLessThan(0.01);
    expect(up).toBeGreaterThanOrEqual(0.9); expect(down).toBeLessThanOrEqual(1.1);
    expect(speedFactor(FLAT_TERRAIN, 1, 1, 1, 0)).toBe(1);
  });
});

describe('together with 2D colliders', () => {
  it('moveOnGround on flat terrain equals CollisionWorld.move exactly', () => {
    const mk = () => { const w = new CollisionWorld(4); w.add(makeObb({ cx: 0, cy: 1, cz: 0, sx: 4, sy: 2, sz: 1 }, { x: 5, y: 0, z: 0, rotY: 0.3, scale: 1 })); return w; };
    const a = { x: 0, z: 0.2 }, b = { x: 0, z: 0.2 };
    const wa = mk(), wb = mk();
    for (let i = 0; i < 80; i++) { wa.move(a, 0.12, 0.01, 0.45); moveOnGround(wb, FLAT_TERRAIN, b, 0.12, 0.01, 0.45); }
    expect(b.x).toBe(a.x); expect(b.z).toBe(a.z);
  });
  it('a wall on a terrace blocks only a player standing at its height', () => {
    const t = buildTerrain({ terraces: [{ id: 'T', y: 4, shape: { rect: { x: 0, z: 0, hx: 20, hz: 20 } } }] }, { lanes: [] });
    const w = new CollisionWorld(4);
    w.add(makeObb({ cx: 0, cy: 0.9, cz: 0, sx: 1, sy: 1.8, sz: 6 }, { x: 5, y: 4, z: 0, rotY: 0, scale: 1 })); // on the terrace
    w.add(makeObb({ cx: 0, cy: 0.9, cz: 0, sx: 1, sy: 1.8, sz: 6 }, { x: -5, y: 0, z: 0, rotY: 0, scale: 1 })); // a wall far below, roof at 1.8
    const p = { x: 0, z: 0 };
    for (let i = 0; i < 100; i++) moveOnGround(w, t, p, 0.1, 0, 0.45);
    expect(p.x).toBeLessThan(5); expect(p.x).toBeGreaterThan(4);
    const q = { x: 0, z: 0 };
    for (let i = 0; i < 100; i++) moveOnGround(w, t, q, -0.1, 0, 0.45);
    expect(q.x).toBeLessThan(-6); // walked over the low wall's footprint: its top is 2.2 m below the feet
  });
});
