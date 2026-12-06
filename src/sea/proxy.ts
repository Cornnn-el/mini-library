import { BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Color, IcosahedronGeometry, RingGeometry } from 'three';
import { mulberry32 } from '../world/town/rng';

/** Island silhouette seen from the sea. Coordinates are island-local, centered on the island pivot, y up from the water line. */
export interface ProxyHouse { x: number; y: number; z: number; rot: number; s: number; wall: number; roof: number }
export interface ProxyData {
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

/** `peak` is the hill height in meters: the theme gives hill towns a taller silhouette. */
export function buildProxy(seed: number, radius: number, pierTip: { x: number; z: number }, peak = PEAK): ProxyData {
  const height = makeHeight(seed, peak);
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
  for (let tries = 0; houses.length < HOUSES && tries < 400; tries++) {
    const a = rnd() * Math.PI * 2, rn = 0.18 + rnd() * 0.55;
    const x = Math.cos(a) * radius * rn, z = Math.sin(a) * radius * rn, y = height(a, rn);
    const w = rnd(), rf = rnd(), rot = rnd() * Math.PI * 2, s = 0.8 + rnd() * 0.5;
    if (y < 1.5) continue;
    if (Math.hypot(x - pierTip.x, z - pierTip.z) < 16) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < 7)) continue;
    houses.push({ x, y: y - 0.3, z, rot, s, wall: Math.floor(w * 5), roof: Math.floor(rf * 3) });
  }
  // Tower on the highest point near the middle.
  let tower = { x: 0, y: 0, z: 0 };
  for (let a = 0; a < Math.PI * 2; a += 0.2) for (let rn = 0; rn <= 0.3; rn += 0.1) {
    const y = height(a, rn);
    if (y > tower.y) tower = { x: Math.cos(a) * radius * rn, y, z: Math.sin(a) * radius * rn };
  }
  return {
    hill, houses, tower, radius,
    beacon: { x: pierTip.x, y: BEACON_HEIGHT, z: pierTip.z },
    pier: { x0: pierTip.x - 10, x1: pierTip.x, z: pierTip.z },
  };
}

/** Sand near the water, theme grass above it fading to rock on the peak. Writes a `color` attribute. */
export function paintHill(hill: BufferGeometry, grass: string, rock = '#8b8274') {
  const p = hill.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  const sand = new Color('#dccd9f'), g = new Color(grass), g2 = new Color(grass).multiplyScalar(0.72), r = new Color(rock), tmp = new Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    tmp.copy(sand).lerp(g, smooth(0.9, 2.6, y)).lerp(g2, smooth(4, 14, y)).lerp(r, smooth(17, 24, y));
    c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
  }
  hill.setAttribute('color', new BufferAttribute(c, 3));
}

/** Small shared parts. */
export function partGeometries() {
  const body = new BoxGeometry(3.6, 2.6, 3).translate(0, 1.3, 0);
  const roof = new ConeGeometry(3.1, 1.9, 4, 1).rotateY(Math.PI / 4).translate(0, 2.6 + 0.95, 0);
  const tower = new CylinderGeometry(1.5, 1.9, 9, 8, 1).translate(0, 4.5, 0);
  const cap = new ConeGeometry(2.3, 3, 8, 1).translate(0, 9 + 1.5, 0);
  const deck = new BoxGeometry(1, 0.35, 1.6).translate(0.5, 0.18, 0);
  const pole = new CylinderGeometry(0.1, 0.12, BEACON_HEIGHT, 5, 1).translate(0, BEACON_HEIGHT / 2, 0);
  const lantern = new IcosahedronGeometry(0.45, 0);
  const ring = new RingGeometry(1, 1.12, 48);
  return { body, roof, tower, cap, deck, pole, lantern, ring };
}

const tris = (g: BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
/** Triangles one island adds to the frame: hill, houses, tower, pier, beacon and the dock ring. */
export function proxyTriangles(d: ProxyData): number {
  const p = partGeometries();
  const t = tris(d.hill) + d.houses.length * (tris(p.body) + tris(p.roof)) + tris(p.tower) + tris(p.cap) + tris(p.deck) + tris(p.pole) + tris(p.lantern) + tris(p.ring) * 2 + 2;
  Object.values(p).forEach((g) => g.dispose());
  return t;
}
