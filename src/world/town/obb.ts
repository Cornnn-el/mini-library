/**
 * Oriented boxes on the ground plane (rotation about Y only) with a vertical extent.
 * Local frame follows three.js: rotY turns local +x to world (cos, -sin) and local +z to (sin, cos).
 */
export interface LocalBox { cx: number; cy: number; cz: number; sx: number; sy: number; sz: number }
export interface BoxPlacement { x: number; y: number; z: number; rotY: number; scale: number }
export interface Obb {
  cx: number; cz: number; hx: number; hz: number; cos: number; sin: number;
  y0: number; y1: number;
  minX: number; maxX: number; minZ: number; maxZ: number;
  /** scratch stamp used by SpatialHash to de-duplicate query results */
  mark: number;
}

export function makeObb(b: LocalBox, p: BoxPlacement): Obb {
  const cos = Math.cos(p.rotY), sin = Math.sin(p.rotY), k = p.scale;
  const lx = b.cx * k, lz = b.cz * k;
  const cx = p.x + lx * cos + lz * sin;
  const cz = p.z - lx * sin + lz * cos;
  const hx = (b.sx * k) / 2, hz = (b.sz * k) / 2;
  const ex = hx * Math.abs(cos) + hz * Math.abs(sin);
  const ez = hx * Math.abs(sin) + hz * Math.abs(cos);
  return {
    cx, cz, hx, hz, cos, sin,
    y0: p.y + (b.cy - b.sy / 2) * k, y1: p.y + (b.cy + b.sy / 2) * k,
    minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez, mark: 0,
  };
}

const toLx = (o: Obb, dx: number, dz: number) => dx * o.cos - dz * o.sin;
const toLz = (o: Obb, dx: number, dz: number) => dx * o.sin + dz * o.cos;

export function pointInObb(o: Obb, x: number, z: number): boolean {
  const lx = toLx(o, x - o.cx, z - o.cz), lz = toLz(o, x - o.cx, z - o.cz);
  return Math.abs(lx) <= o.hx && Math.abs(lz) <= o.hz;
}

export function distToObb(o: Obb, x: number, z: number): number {
  const dx = x - o.cx, dz = z - o.cz;
  const lx = toLx(o, dx, dz), lz = toLz(o, dx, dz);
  const qx = Math.max(0, Math.abs(lx) - o.hx), qz = Math.max(0, Math.abs(lz) - o.hz);
  return Math.hypot(qx, qz);
}

/** Push a circle (mutating p) out of the box. Sliding falls out of pushing along the contact normal. */
export function pushOutCircle(o: Obb, p: { x: number; z: number }, r: number): boolean {
  const dx = p.x - o.cx, dz = p.z - o.cz;
  const lx = toLx(o, dx, dz), lz = toLz(o, dx, dz);
  const qx = Math.max(-o.hx, Math.min(o.hx, lx)), qz = Math.max(-o.hz, Math.min(o.hz, lz));
  let nx: number, nz: number;
  if (qx === lx && qz === lz) {
    // centre inside: leave through the nearest face
    const fx = o.hx - Math.abs(lx), fz = o.hz - Math.abs(lz);
    if (fx < fz) { nx = Math.sign(lx || 1) * (o.hx + r); nz = lz; }
    else { nx = lx; nz = Math.sign(lz || 1) * (o.hz + r); }
  } else {
    const ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
    if (d >= r) return false;
    nx = qx + (ex / d) * r; nz = qz + (ez / d) * r;
  }
  p.x = o.cx + nx * o.cos + nz * o.sin;
  p.z = o.cz - nx * o.sin + nz * o.cos;
  return true;
}

/** 2D SAT overlap; boxes that only touch do not overlap. */
export function obbsOverlap(a: Obb, b: Obb, eps = 1e-6): boolean {
  const axes: [number, number][] = [[a.cos, -a.sin], [a.sin, a.cos], [b.cos, -b.sin], [b.sin, b.cos]];
  const dx = b.cx - a.cx, dz = b.cz - a.cz;
  for (const [ax, az] of axes) {
    const ra = a.hx * Math.abs(a.cos * ax - a.sin * az) + a.hz * Math.abs(a.sin * ax + a.cos * az);
    const rb = b.hx * Math.abs(b.cos * ax - b.sin * az) + b.hz * Math.abs(b.sin * ax + b.cos * az);
    if (Math.abs(dx * ax + dz * az) >= ra + rb - eps) return false;
  }
  return true;
}

/**
 * Segment a→b against the box grown by `pad` on every side (3D slab test).
 * Returns entry fraction 0..1 (0 when a is inside) or -1 for a miss.
 */
export function segmentHit(
  o: Obb, ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad: number,
): number {
  const a0 = toLx(o, ax - o.cx, az - o.cz), a1 = toLz(o, ax - o.cx, az - o.cz);
  const b0 = toLx(o, bx - o.cx, bz - o.cz), b1 = toLz(o, bx - o.cx, bz - o.cz);
  let t0 = 0, t1 = 1;
  const slabs: [number, number, number, number][] = [
    [a0, b0 - a0, -o.hx - pad, o.hx + pad],
    [a1, b1 - a1, -o.hz - pad, o.hz + pad],
    [ay, by - ay, o.y0 - pad, o.y1 + pad],
  ];
  for (const [s, d, lo, hi] of slabs) {
    if (Math.abs(d) < 1e-12) {
      if (s < lo || s > hi) return -1;
    } else {
      let u = (lo - s) / d, v = (hi - s) / d;
      if (u > v) { const t = u; u = v; v = t; }
      if (u > t0) t0 = u;
      if (v < t1) t1 = v;
      if (t0 > t1) return -1;
    }
  }
  return t0;
}
