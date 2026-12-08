import { describe, expect, it } from 'vitest';
import { THEMES, themeFor } from '../themes/themes';
import { ISLAND, SHORE_RADIUS } from './layout';
import { PROXY_STYLES, buildProxy, proxyPalette, proxyTriangles, type ProxyStyle } from './proxy';

const pier = { x: ISLAND.pierTip.x - ISLAND.pivot.x, z: ISLAND.pierTip.z - ISLAND.pivot.z };
const make = (seed: number, style: ProxyStyle) => buildProxy(seed, SHORE_RADIUS, pier, themeFor(style === 'asia' ? 'japan' : style === 'mediterranean' ? 'mediterranean' : 'german').proxyPeak, style);
const top = (d: ReturnType<typeof make>) => { const p = d.hill.getAttribute('position'); let t = 0; for (let i = 0; i < p.count; i++) t = Math.max(t, p.getY(i)); return t; };

describe('proxy style per theme', () => {
  it('maps German, Japanese and Mediterranean themes to their own silhouette', () => {
    expect(themeFor('german').proxyStyle).toBe('german');
    expect(themeFor('japan').proxyStyle).toBe('asia');
    expect(themeFor('mediterranean').proxyStyle).toBe('mediterranean');
  });
  it('gives every theme a known style, and unknown ids fall back to the first theme', () => {
    for (const t of THEMES) expect(PROXY_STYLES).toContain(t.proxyStyle);
    expect(themeFor('nope').proxyStyle).toBe('german');
  });
});

describe('every style', () => {
  it('stays under 3000 triangles per island, for several seeds', () => {
    for (const s of PROXY_STYLES) for (const seed of [1, 2, 99, 123456]) expect(proxyTriangles(make(seed, s), s), `${s} seed ${seed}`).toBeLessThan(3000);
  });
  it('slopes down to the water at the shore circle', () => {
    for (const s of PROXY_STYLES) {
      const p = make(4, s).hill.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) > SHORE_RADIUS * 0.99) expect(p.getY(i), s).toBeLessThan(0.8);
    }
  });
  it('is deterministic for a seed', () => {
    for (const s of PROXY_STYLES) expect(make(8, s).houses).toEqual(make(8, s).houses);
  });
});

describe('silhouettes differ the way the brief says', () => {
  it('the Japanese hill is taller than the German one and is cut into steps', () => {
    expect(top(make(5, 'asia'))).toBeGreaterThan(top(make(5, 'german')) + 8);
    // Terraces: many hill vertices sit on a few flat levels.
    const p = make(5, 'asia').hill.getAttribute('position'), levels = new Map<number, number>();
    for (let i = 0; i < p.count; i++) { const k = Math.round(p.getY(i) * 10); levels.set(k, (levels.get(k) ?? 0) + 1); }
    const flat = [...levels.values()].filter((n) => n >= 20).length;
    expect(flat).toBeGreaterThanOrEqual(3);
  });
  it('the Mediterranean cliff is the tallest and has a steep side', () => {
    expect(top(make(5, 'mediterranean'))).toBeGreaterThan(top(make(5, 'asia')) - 1);
    const p = make(5, 'mediterranean').hill.getAttribute('position');
    // steep: somewhere a vertex is >9 m above another one less than 6 m away in the plane
    let steep = false;
    for (let i = 0; i < p.count && !steep; i++) for (let j = i + 1; j < p.count; j++) {
      if (Math.hypot(p.getX(i) - p.getX(j), p.getZ(i) - p.getZ(j)) < 6 && Math.abs(p.getY(i) - p.getY(j)) > 9) { steep = true; break; }
    }
    expect(steep).toBe(true);
  });
  it('only the Japanese island has red lanterns and only the Mediterranean one has cypresses', () => {
    expect(make(2, 'asia').lanterns.length).toBeGreaterThanOrEqual(8);
    expect(make(2, 'german').lanterns.length + make(2, 'mediterranean').lanterns.length).toBe(0);
    expect(make(2, 'mediterranean').cypress.length).toBeGreaterThanOrEqual(5);
    expect(make(2, 'german').cypress.length + make(2, 'asia').cypress.length).toBe(0);
  });
  it('the Mediterranean island has more, stacked houses than the German one', () => {
    expect(make(2, 'mediterranean').houses.length).toBeGreaterThan(make(2, 'german').houses.length * 2);
  });
  it('houses keep clear of the pier in every style', () => {
    for (const s of PROXY_STYLES) for (const h of make(3, s).houses) expect(Math.hypot(h.x - pier.x, h.z - pier.z)).toBeGreaterThan(12);
  });
});

describe('proxyPalette', () => {
  it('Mediterranean uses pastel walls and terracotta roofs whatever the theme says', () => {
    const p = proxyPalette('mediterranean', themeFor('mediterranean'));
    expect(p.walls).toEqual([0xf4c7a1, 0xf3d57a, 0xf0a8b8, 0x9fcdf0]);
    expect(p.roofs.every((c) => ((c >> 16) & 255) > ((c & 255) + 40))).toBe(true); // reddish
  });
  it('other styles follow the theme palette', () => {
    expect(proxyPalette('german', themeFor('german')).walls).toEqual(themeFor('german').kitWalls);
    expect(proxyPalette('asia', themeFor('japan')).roofs).toEqual(themeFor('japan').kitRoofs);
    expect(proxyPalette('generic', themeFor('german')).walls).toEqual(themeFor('german').kitWalls);
  });
});
