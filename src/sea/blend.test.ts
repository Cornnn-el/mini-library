import { describe, expect, it } from 'vitest';
import { NEUTRAL_SEA, SEA, SEA_BLEND } from '../config';
import { THEMES, themeFor } from '../themes/themes';
import { Look, blendLook, blendWeights, lookOf, neutralLook } from './blend';

const W = () => ({ w: [0, 0, 0], idx: [0, 0, 0] });
const run = (d: number[]) => { const o = W(); const k = blendWeights(d, d.length, SEA_BLEND.farM, SEA_BLEND.nearM, SEA_BLEND.maxContributors, o.w, o.idx); return { k, ...o, neutral: 1 - o.w.slice(0, k).reduce((a, b) => a + b, 0) }; };

const heap = () => (globalThis as unknown as { process: { memoryUsage: () => { heapUsed: number } } }).process.memoryUsage().heapUsed;

describe('blendWeights', () => {
  it('is all neutral beyond the far distance', () => {
    const r = run([300, 500, 900]);
    expect(r.k).toBe(0);
    expect(r.neutral).toBe(1);
  });
  it('is the full island at or inside the near distance', () => {
    const r = run([SEA_BLEND.nearM, 150, 400]);
    expect(r.idx[0]).toBe(0);
    expect(r.w[0]).toBe(1);
    expect(r.neutral).toBe(0); // the nearest island takes everything, even with another one in range
  });
  it('eases between far and near (smoothstep)', () => {
    const mid = (SEA_BLEND.farM + SEA_BLEND.nearM) / 2;
    expect(run([mid]).w[0]).toBeCloseTo(0.5, 5);
    const quarter = SEA_BLEND.farM - (SEA_BLEND.farM - SEA_BLEND.nearM) / 4;
    expect(run([quarter]).w[0]).toBeCloseTo(0.15625, 5);
  });
  it('lets at most three islands contribute, nearest first', () => {
    const r = run([100, 90, 110, 80, 120]);
    expect(r.k).toBe(3);
    expect(r.idx.slice(0, 3)).toEqual([3, 1, 0]);
  });
  it('never exceeds a total of 1', () => {
    for (let a = 0; a < 300; a += 17) for (let b = 0; b < 300; b += 23) {
      const r = run([a, b, 150]);
      expect(r.neutral).toBeGreaterThanOrEqual(-1e-9);
      expect(r.neutral).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it('changes continuously with distance (no jump when the nearest island changes)', () => {
    let prev: number[] | null = null;
    for (let x = 0; x <= 240; x += 0.5) { // boat travels between two islands 240 m apart
      const r = run([x, 240 - x]);
      const cur = [0, 0]; for (let j = 0; j < r.k; j++) cur[r.idx[j]] += r.w[j];
      if (prev) { expect(Math.abs(cur[0] - prev[0])).toBeLessThan(0.05); expect(Math.abs(cur[1] - prev[1])).toBeLessThan(0.05); }
      prev = cur;
    }
  });
  it('reuses the arrays it is given and allocates nothing per call', () => {
    const o = W(), d = [120, 200, 60, 300];
    const k0 = blendWeights(d, 4, SEA_BLEND.farM, SEA_BLEND.nearM, 3, o.w, o.idx);
    const before = heap();
    for (let i = 0; i < 200_000; i++) blendWeights(d, 4, SEA_BLEND.farM, SEA_BLEND.nearM, 3, o.w, o.idx);
    expect(heap() - before).toBeLessThan(8 * 1024 * 1024);
    expect(k0).toBe(3);
  });
});

describe('blendLook', () => {
  const out = new Look();
  const german = lookOf(themeFor('german')), japan = lookOf(themeFor('japan'));
  it('is the neutral look with no islands in range', () => {
    blendLook(out, neutralLook(), [german, japan], [0, 1, 0], [0, 0, 0], 0);
    expect(out.fog.getHex()).toBe(NEUTRAL_SEA.fog);
    expect(out.fogNear).toBe(SEA.fogNear);
    expect(out.fogFar).toBe(SEA.fogFar);
  });
  it('lands exactly on the island theme at the dock, so the dock fade does not jump', () => {
    for (const t of THEMES) {
      const l = lookOf(t);
      blendLook(out, neutralLook(), [l], [0, 0, 0], [1, 0, 0], 1);
      expect(out.fog.getHex()).toBe(l.fog.getHex());
      expect(out.sky[0].getHex()).toBe(l.sky[0].getHex());
      expect(out.sky[2].getHex()).toBe(l.sky[2].getHex());
      expect(out.hemiSky.getHex()).toBe(l.hemiSky.getHex());
      expect(out.sun.getHex()).toBe(l.sun.getHex());
      expect(out.water.getHex()).toBe(l.water.getHex());
      expect(out.fogNear).toBeCloseTo(l.fogNear, 9);
      expect(out.fogFar).toBeCloseTo(l.fogFar, 9);
      expect(out.sunI).toBeCloseTo(l.sunI, 9);
    }
  });
  it('is halfway between neutral and the theme at weight 0.5', () => {
    blendLook(out, neutralLook(), [japan], [0, 0, 0], [0.5, 0, 0], 1);
    expect(out.fogNear).toBeCloseTo((SEA.fogNear + japan.fogNear) / 2, 6);
  });
  it('blends two islands by their weights', () => {
    blendLook(out, neutralLook(), [german, japan], [0, 1, 0], [0.25, 0.25, 0], 2);
    expect(out.sunI).toBeCloseTo(0.5 * neutralLook().sunI + 0.25 * german.sunI + 0.25 * japan.sunI, 6);
  });
  it('gives themes their own sea fog distances, foggier for the misty theme than the clear one', () => {
    expect(lookOf(themeFor('japan')).fogFar).toBeLessThan(lookOf(themeFor('mediterranean')).fogFar);
    expect(lookOf(themeFor('german')).fogFar).toBeLessThanOrEqual(SEA.fogFar);
  });
});

describe('blendWeights on the real ring', () => {
  it('gives the island exactly weight 1 while docked, even with all eight islands around', async () => {
    const { dockZoneWorld } = await import('./layout');
    const docks = Array.from({ length: 8 }, (_, k) => dockZoneWorld(k));
    for (let k = 0; k < 8; k++) {
      const d = docks.map((p) => Math.hypot(p.x - docks[k].x, p.z - docks[k].z));
      const r = run(d);
      expect(r.idx[0]).toBe(k);
      expect(r.w[0]).toBeCloseTo(1, 9);
      expect(r.neutral).toBeCloseTo(0, 9);
    }
  });
});
