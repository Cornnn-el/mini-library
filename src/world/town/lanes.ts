/** Lane centrelines: Catmull-Rom through control points (or a circular arc), resampled by arc length. */
export interface LaneShape {
  points?: [number, number][];
  arc?: { cx: number; cz: number; r: number; from: number; to: number };
}
export interface Curve { xs: Float64Array; zs: Float64Array; cum: Float64Array; length: number }
export interface PointAt { x: number; z: number; tx: number; tz: number; nx: number; nz: number }

const SUB = 16;

export function buildCurve(shape: LaneShape, scale: number): Curve {
  const px: number[] = [], pz: number[] = [];
  if (shape.arc) {
    const a = shape.arc, n = Math.max(8, Math.ceil(Math.abs(a.to - a.from) / 2));
    for (let i = 0; i <= n; i++) {
      const t = ((a.from + ((a.to - a.from) * i) / n) * Math.PI) / 180;
      px.push((a.cx + a.r * Math.cos(t)) * scale);
      pz.push((a.cz + a.r * Math.sin(t)) * scale);
    }
  } else {
    const pts = (shape.points ?? []).map(([x, z]) => [x * scale, z * scale] as const);
    if (pts.length < 2) throw new Error('lane needs at least 2 points');
    const g = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
      for (let k = 0; k < SUB; k++) {
        const t = k / SUB, t2 = t * t, t3 = t2 * t;
        const f = (a: number, b: number, c: number, d: number) =>
          0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        px.push(f(p0[0], p1[0], p2[0], p3[0]));
        pz.push(f(p0[1], p1[1], p2[1], p3[1]));
      }
    }
    px.push(pts[pts.length - 1][0]); pz.push(pts[pts.length - 1][1]);
  }
  const n = px.length, cum = new Float64Array(n);
  for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(px[i] - px[i - 1], pz[i] - pz[i - 1]);
  return { xs: Float64Array.from(px), zs: Float64Array.from(pz), cum, length: cum[n - 1] };
}

export function pointAt(c: Curve, s: number, out: PointAt): PointAt {
  const ss = Math.max(0, Math.min(c.length, s));
  let lo = 0, hi = c.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c.cum[m] <= ss) lo = m; else hi = m; }
  const seg = c.cum[hi] - c.cum[lo] || 1, u = (ss - c.cum[lo]) / seg;
  out.x = c.xs[lo] + (c.xs[hi] - c.xs[lo]) * u;
  out.z = c.zs[lo] + (c.zs[hi] - c.zs[lo]) * u;
  const dx = c.xs[hi] - c.xs[lo], dz = c.zs[hi] - c.zs[lo], l = Math.hypot(dx, dz) || 1;
  out.tx = dx / l; out.tz = dz / l;
  out.nx = -out.tz; out.nz = out.tx; // right-hand side when walking along the lane
  return out;
}

export interface Nearest { s: number; dist: number; lateral: number; x: number; z: number }

export function nearestOnCurve(c: Curve, x: number, z: number): Nearest {
  let best: Nearest = { s: 0, dist: Infinity, lateral: 0, x: 0, z: 0 };
  for (let i = 0; i < c.xs.length - 1; i++) {
    const ax = c.xs[i], az = c.zs[i], dx = c.xs[i + 1] - ax, dz = c.zs[i + 1] - az;
    const l2 = dx * dx + dz * dz || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    const qx = ax + dx * u, qz = az + dz * u, d = Math.hypot(x - qx, z - qz);
    if (d < best.dist) {
      const l = Math.sqrt(l2);
      // right-hand normal = (-tz, tx)
      best = { s: c.cum[i] + u * l, dist: d, lateral: ((x - qx) * -dz + (z - qz) * dx) / l, x: qx, z: qz };
    }
  }
  return best;
}
