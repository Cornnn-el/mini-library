import { describe, expect, it } from 'vitest';
import { buildProxy, proxyTriangles } from './proxy';
import { ISLAND, SHORE_RADIUS } from './layout';

const pier = { x: ISLAND.pierTip.x - ISLAND.pivot.x, z: ISLAND.pierTip.z - ISLAND.pivot.z };
const make = (seed: number) => buildProxy(seed, SHORE_RADIUS, pier);

describe('island proxy', () => {
  it('stays under 3000 triangles', () => {
    for (const seed of [1, 2, 99, 123456]) expect(proxyTriangles(make(seed))).toBeLessThan(3000);
  });
  it('is the same island for the same seed, and another one for another seed', () => {
    const a = make(7), b = make(7), c = make(8);
    expect(Array.from(a.hill.getAttribute('position').array)).toEqual(Array.from(b.hill.getAttribute('position').array));
    expect(a.houses).toEqual(b.houses);
    expect(Array.from(a.hill.getAttribute('position').array)).not.toEqual(Array.from(c.hill.getAttribute('position').array));
  });
  it('is about 110 m wide: the hill reaches the shore circle and no further', () => {
    const p = make(3).hill.getAttribute('position');
    let maxR = 0;
    for (let i = 0; i < p.count; i++) maxR = Math.max(maxR, Math.hypot(p.getX(i), p.getZ(i)));
    expect(maxR).toBeLessThanOrEqual(SHORE_RADIUS + 1e-3);
    expect(maxR).toBeGreaterThan(SHORE_RADIUS * 0.98);
  });
  it('slopes down to a sand rim at the water line and has a hilltop above it', () => {
    const d = make(3), p = d.hill.getAttribute('position');
    let edge = 0, top = 0, ne = 0;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i);
      if (r > SHORE_RADIUS * 0.99) { edge = Math.max(edge, y); ne++; }
      top = Math.max(top, y);
    }
    expect(ne).toBeGreaterThan(8);
    expect(edge).toBeLessThan(0.6);
    expect(top).toBeGreaterThan(10);
  });
  it('puts instanced houses and one tower on the island, never on the pier path, at a sensible height', () => {
    const d = make(5);
    expect(d.houses.length).toBeGreaterThanOrEqual(12);
    for (const h of d.houses) {
      expect(Math.hypot(h.x, h.z)).toBeLessThan(SHORE_RADIUS * 0.8);
      expect(h.y).toBeGreaterThan(0.5);
      expect(Math.hypot(h.x - pier.x, h.z - pier.z)).toBeGreaterThan(12);
    }
    expect(Math.hypot(d.tower.x, d.tower.z)).toBeLessThan(SHORE_RADIUS * 0.5);
  });
  it('gives a beacon at the pier tip', () => {
    expect(make(5).beacon).toEqual({ x: pier.x, y: expect.any(Number), z: pier.z });
  });
});
