import type { ProfilePoint } from './spec';

/**
 * Monotone cubic (Fritsch-Carlson) through control points: smooth in arc length, flat runs stay flat and
 * a slope between two levels never overshoots them. Holds the end values outside the range.
 */
export function makePchip(points: readonly ProfilePoint[]): (s: number) => number {
  if (!points.length) throw new Error('lane profile needs at least 1 point');
  const p = [...points].sort((a, b) => a.s - b.s);
  const n = p.length;
  if (n === 1) return () => p[0].y;
  const h: number[] = [], d: number[] = [];
  for (let i = 0; i < n - 1; i++) { h.push(p[i + 1].s - p[i].s || 1e-9); d.push((p[i + 1].y - p[i].y) / h[i]); }
  const m = new Array<number>(n).fill(0);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) { // keep each tangent pair inside the monotone region
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], r = a * a + b * b;
    if (r > 9) { const t = 3 / Math.sqrt(r); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (s: number) => {
    if (s <= p[0].s) return p[0].y;
    if (s >= p[n - 1].s) return p[n - 1].y;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p[mid].s <= s) lo = mid; else hi = mid; }
    const t = (s - p[lo].s) / h[lo], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[lo].y + (t3 - 2 * t2 + t) * h[lo] * m[lo] + (-2 * t3 + 3 * t2) * p[hi].y + (t3 - t2) * h[lo] * m[hi];
  };
}
