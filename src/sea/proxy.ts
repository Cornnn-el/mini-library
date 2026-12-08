import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Color, IcosahedronGeometry, RingGeometry, SphereGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../world/town/rng';

/** Island silhouette seen from the sea. Coordinates are island-local, centered on the island pivot, y up from the water line. */
export interface ProxyHouse { x: number; y: number; z: number; rot: number; s: number; wall: number; roof: number }
/** Silhouette family: german = low green hill with steep red roofs, asia = terraced hill with stepped grey roofs and a pavilion,
 *  mediterranean = tall rocky cliff with stacked pastel boxes and a domed church, generic = the plain recolored island. */
export type ProxyStyle = 'german' | 'asia' | 'mediterranean' | 'generic';
export const PROXY_STYLES: ProxyStyle[] = ['german', 'asia', 'mediterranean', 'generic'];
export interface ProxyData {
  lanterns: { x: number; y: number; z: number }[];
  cypress: { x: number; y: number; z: number; s: number }[];
  hill: BufferGeometry;
  houses: ProxyHouse[];
  tower: { x: number; y: number; z: number };
  beacon: { x: number; y: number; z: number };
  pier: { x0: number; x1: number; z: number };
  radius: number;
}

const RINGS = 16, SEGS = 36, PEAK = 25, HOUSES = 18;
export const BEACON_HEIGHT = 3.2;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hill profile for one island: height at angle `a` and normalized radius `rn` (0 center, 1 shore). */
function makeHeight(seed: number, top = PEAK) {
  const r = mulberry32(seed * 7919 + 13);
  const p = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  const bump = { a: r() * 6.28, d: 0.15 + r() * 0.2 };
  return (a: number, rn: number) => {
    const n = 0.5 * Math.sin(2 * a + p[0] + rn * 3) + 0.3 * Math.sin(3 * a + p[1] - rn * 5) + 0.2 * Math.sin(5 * a + p[2] + rn * 7);
    const body = Math.pow(Math.max(0, 1 - rn * rn), 1.5);
    const peak = 1 + 0.35 * Math.exp(-(((rn * Math.cos(a) - bump.d * Math.cos(bump.a)) ** 2) + ((rn * Math.sin(a) - bump.d * Math.sin(bump.a)) ** 2)) * 14);
    return 0.25 + top * body * peak * (0.72 + 0.28 * n) * (0.9 + 0.1 * Math.sin(p[3] + a));
  };
}

/** Style-specific hill profile on top of the shared noise: steps for the Asian hill, a plateau with steep sides for the cliff. */
function shaped(style: ProxyStyle, base: (a: number, rn: number) => number, peak: number) {
  if (style === 'asia') {
    const n = 6;
    return (a: number, rn: number) => { const u = Math.min(1, (base(a, rn) - 0.25) / peak) * n, f = Math.floor(u); return 0.25 + peak * (f + smooth(0.55, 0.95, u - f)) / n; };
  }
  if (style === 'mediterranean') return (a: number, rn: number) => 0.25 + peak * Math.pow(smooth(0.02, 0.4, Math.min(1, (base(a, rn) - 0.25) / peak)), 0.65);
  return base;
}

/** `peak` is the hill height in meters; `style` picks the silhouette (see ProxyStyle). */
export function buildProxy(seed: number, radius: number, pierTip: { x: number; z: number }, peak = PEAK, style: ProxyStyle = 'generic'): ProxyData {
  const height = shaped(style, makeHeight(seed, peak), peak);
  const pos = new Float32Array((1 + RINGS * SEGS) * 3);
  const idx: number[] = [];
  const setV = (i: number, x: number, y: number, z: number) => { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; };
  setV(0, 0, height(0, 0), 0);
  for (let i = 1; i <= RINGS; i++) {
    const rn = i / RINGS;
    for (let s = 0; s < SEGS; s++) {
      const a = (s / SEGS) * Math.PI * 2;
      setV(1 + (i - 1) * SEGS + s, Math.cos(a) * radius * rn, height(a, rn), Math.sin(a) * radius * rn);
    }
  }
  const at = (ring: number, s: number) => (ring === 0 ? 0 : 1 + (ring - 1) * SEGS + (s % SEGS));
  for (let s = 0; s < SEGS; s++) idx.push(0, at(1, s + 1), at(1, s)); // winding: seen from above, counter-clockwise in x,z with z toward the viewer
  for (let i = 1; i < RINGS; i++) for (let s = 0; s < SEGS; s++) {
    idx.push(at(i, s), at(i, s + 1), at(i + 1, s));
    idx.push(at(i, s + 1), at(i + 1, s + 1), at(i + 1, s));
  }
  const hill = new BufferGeometry();
  hill.setAttribute('position', new BufferAttribute(pos, 3));
  hill.setIndex(idx);
  hill.computeVertexNormals();

  // Houses on the middle slopes, away from the pier.
  const rnd = mulberry32(seed * 104729 + 7);
  const houses: ProxyHouse[] = [];
  const want = style === 'mediterranean' ? 56 : style === 'german' ? 14 : HOUSES, gap = style === 'mediterranean' ? 3.6 : style === 'german' ? 6 : 7;
  for (let tries = 0; houses.length < want && tries < 1600; tries++) {
    const a = rnd() * Math.PI * 2, rn = style === 'mediterranean' ? 0.4 + rnd() * 0.45 : 0.18 + rnd() * 0.55; // the cliff town climbs its face
    const x = Math.cos(a) * radius * rn, z = Math.sin(a) * radius * rn, y = height(a, rn);
    const w = rnd(), rf = rnd(), s = (style === 'german' ? 0.6 : style === 'mediterranean' ? 0.7 : 0.8) + rnd() * (style === 'mediterranean' ? 0.3 : 0.5);
    // Asian and Mediterranean houses face downhill in rows (square to the slope); the others turn any way.
    const rot = style === 'asia' || style === 'mediterranean' ? Math.round(a / (Math.PI / 2)) * (Math.PI / 2) : rnd() * Math.PI * 2;
    if (y < 1.5) continue;
    if (Math.hypot(x - pierTip.x, z - pierTip.z) < 16) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < gap)) continue;
    houses.push({ x, y: y - 0.3, z, rot, s, wall: Math.floor(w * 5), roof: Math.floor(rf * 3) });
  }
  // Tower on the highest point near the middle.
  let tower = { x: 0, y: 0, z: 0 };
  if (style === 'mediterranean') { // the church stands on the cliff edge facing the pier so it shows against the sky
    const pa = Math.atan2(pierTip.z, pierTip.x), rn = 0.5;
    tower = { x: Math.cos(pa + 0.35) * radius * rn, y: height(pa + 0.35, rn), z: Math.sin(pa + 0.35) * radius * rn };
    for (let i = houses.length - 1; i >= 0; i--) if (Math.hypot(houses[i].x - tower.x, houses[i].z - tower.z) < 9) houses.splice(i, 1);
  } else for (let a = 0; a < Math.PI * 2; a += 0.2) for (let rn = 0; rn <= 0.3; rn += 0.1) {
    const y = height(a, rn);
    if (y > tower.y) tower = { x: Math.cos(a) * radius * rn, y, z: Math.sin(a) * radius * rn };
  }
  // Red lanterns by the doors of some Asian houses; dark cypresses on the Mediterranean slopes.
  const lanterns = style === 'asia' ? houses.slice(0, 12).map((h) => ({ x: h.x + 1.9 * h.s * Math.cos(h.rot), y: h.y + 1.4, z: h.z - 1.9 * h.s * Math.sin(h.rot) })) : [];
  const cypress: ProxyData['cypress'] = [];
  if (style === 'mediterranean') {
    const cr = mulberry32(seed * 31 + 5);
    for (let tries = 0; cypress.length < 7 && tries < 300; tries++) {
      const a = cr() * Math.PI * 2, rn = 0.15 + cr() * 0.6, x = Math.cos(a) * radius * rn, z = Math.sin(a) * radius * rn, y = height(a, rn);
      if (y < 3 || Math.hypot(x - pierTip.x, z - pierTip.z) < 14 || houses.some((h) => Math.hypot(h.x - x, h.z - z) < 4) || Math.hypot(x - tower.x, z - tower.z) < 8) continue;
      cypress.push({ x, y: y - 0.2, z, s: 0.8 + cr() * 0.5 });
    }
  }
  return {
    hill, houses, tower, radius, lanterns, cypress,
    beacon: { x: pierTip.x, y: BEACON_HEIGHT, z: pierTip.z },
    pier: { x0: pierTip.x - 10, x1: pierTip.x, z: pierTip.z },
  };
}

/** Sand near the water, theme grass above it fading to rock on the peak. Writes a `color` attribute. */
export function paintHill(hill: BufferGeometry, grass: string, rock = '#8b8274', rockFrom = 17, rockTo = 24) {
  const p = hill.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const sand = new Color('#dccd9f'), g = new Color(grass), g2 = new Color(grass).multiplyScalar(0.72), r = new Color(rock), tmp = new Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    tmp.copy(sand).lerp(g, smooth(0.9, 2.6, y)).lerp(g2, smooth(4, Math.max(5, rockFrom - 3), y)).lerp(r, smooth(rockFrom, rockTo, y));
    c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
  }
  hill.setAttribute('color', new BufferAttribute(c, 3));
}

/** Hill colors per style: the cliff is mostly bare rock, the tall Asian hill stays green nearly to the top. */
export function paintFor(style: ProxyStyle, hill: BufferGeometry, grass: string) {
  if (style === 'mediterranean') paintHill(hill, grass, '#e2d4b6', 2, 8);
  else if (style === 'asia') paintHill(hill, grass, '#8b8274', 30, 38);
  else paintHill(hill, grass);
}

/** Wall, roof and dome colors. Mediterranean is fixed pastel and terracotta; the rest follow the theme. */
export function proxyPalette(style: ProxyStyle, theme: { kitWalls: number[]; kitRoofs: number[] }) {
  if (style === 'mediterranean') return { walls: [0xf4c7a1, 0xf3d57a, 0xf0a8b8, 0x9fcdf0], roofs: [0xc4673f, 0xb85a36, 0xd2784c], cap: 0xc4673f };
  return { walls: theme.kitWalls, roofs: theme.kitRoofs, cap: style === 'asia' ? theme.kitRoofs[theme.kitRoofs.length - 1] : theme.kitRoofs[0] };
}

const pyramid = (r: number, h: number, y: number) => new ConeGeometry(r, h, 4, 1).rotateY(Math.PI / 4).translate(0, y + h / 2, 0);
const box = (w: number, h: number, d: number, y: number, x = 0, z = 0) => new BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const merge = (gs: BufferGeometry[]) => { const m = mergeGeometries(gs)!; gs.forEach((g) => g.dispose()); return m; };

/** Small shared parts; the house, tower and cap shapes depend on the style. */
export function partGeometries(style: ProxyStyle = 'generic') {
  let body: BufferGeometry = new BoxGeometry(3.6, 2.6, 3).translate(0, 1.3, 0);
  let roof: BufferGeometry = new ConeGeometry(3.1, 1.9, 4, 1).rotateY(Math.PI / 4).translate(0, 2.6 + 0.95, 0);
  let tower: BufferGeometry = new CylinderGeometry(1.5, 1.9, 9, 8, 1).translate(0, 4.5, 0);
  let cap: BufferGeometry = new ConeGeometry(2.3, 3, 8, 1).translate(0, 9 + 1.5, 0);
  if (style === 'german') { // tiny steep houses, a tower with a long pointed roof
    body = box(2.6, 2.2, 2.2, 0);
    roof = new ConeGeometry(2.4, 3.2, 4, 1).rotateY(Math.PI / 4).translate(0, 2.2 + 1.6, 0);
    cap = new ConeGeometry(2.1, 6, 8, 1).translate(0, 9 + 3, 0);
  } else if (style === 'asia') { // wide low houses under two stacked grey roofs, a three-tier pavilion
    body = box(3.8, 1.8, 3.2, 0);
    roof = merge([pyramid(3.4, 0.9, 1.8), pyramid(2.2, 0.8, 2.6)]);
    tower = merge([box(5, 2.2, 5, 0), box(3.4, 1.8, 3.4, 3.4), box(2.4, 1.6, 2.4, 6.3)]);
    cap = merge([pyramid(4.8, 1.2, 2.2), pyramid(3.7, 1.1, 5.2), pyramid(3, 1.6, 7.9), new CylinderGeometry(0.08, 0.08, 1.6, 4).translate(0, 10.3, 0)]);
  } else if (style === 'mediterranean') { // boxy houses with flat terracotta tops, a church with a dome and a bell tower
    body = box(3.4, 3.2, 3.4, 0);
    roof = pyramid(2.9, 0.8, 3.2);
    tower = merge([box(4.6, 3.6, 7, 0), box(2.2, 9, 2.2, 0, 0, -4.2), new CylinderGeometry(2, 2, 1.6, 12).translate(0, 3.6 + 0.8, 0)]);
    cap = merge([new SphereGeometry(2.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 5.2, 0), new ConeGeometry(1.7, 2.6, 4, 1).rotateY(Math.PI / 4).translate(0, 9 + 1.3, -4.2)]);
  }
  const deck = new BoxGeometry(1, 0.35, 1.6).translate(0.5, 0.18, 0);
  const pole = new CylinderGeometry(0.1, 0.12, BEACON_HEIGHT, 5, 1).translate(0, BEACON_HEIGHT / 2, 0);
  const lantern = new IcosahedronGeometry(0.45, 0);
  const ring = new RingGeometry(1, 1.12, 48);
  const dot = new IcosahedronGeometry(0.32, 0); // red lantern dot
  const tree = new ConeGeometry(0.75, 4.6, 5, 1).translate(0, 2.3, 0); // cypress
  return { body, roof, tower, cap, deck, pole, lantern, ring, dot, tree };
}

const tris = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
/** Triangles one island adds to the frame: hill, houses, tower, pier, beacon, dock ring and the style's extras. */
export function proxyTriangles(d: ProxyData, style: ProxyStyle = 'generic'): number {
  const p = partGeometries(style);
  const t = tris(d.hill) + d.houses.length * (tris(p.body) + tris(p.roof)) + tris(p.tower) + tris(p.cap) + tris(p.deck) + tris(p.pole) + tris(p.lantern) + tris(p.ring) * 2 + 2
    + d.lanterns.length * tris(p.dot) + d.cypress.length * tris(p.tree);
  Object.values(p).forEach((g) => g.dispose());
  return t;
}
