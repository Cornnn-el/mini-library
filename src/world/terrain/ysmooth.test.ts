import { describe, expect, it } from 'vitest';
import { Y_SMOOTH_TIME } from '../../config';
import { smoothY, type YState } from './ysmooth';

const run = (s: YState, target: (t: number) => number, seconds: number, dt: number, jitter = 0) => {
  const ys: number[] = []; let t = 0, n = 0;
  while (t < seconds) { const d = dt * (1 + jitter * Math.sin(n++ * 1.7)); t += d; smoothY(s, target(t), Y_SMOOTH_TIME, d); ys.push(s.y); }
  return ys;
};

describe('smoothY (critically damped)', () => {
  it('reaches a step in well under half a second and never overshoots', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      const s = { y: 0, v: 0 }, ys = run(s, () => 1.8, 0.6, dt);
      expect(Math.max(...ys)).toBeLessThanOrEqual(1.8 + 1e-9); expect(s.y).toBeGreaterThan(1.79);
      for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1] - 1e-12);
    }
  });
  it('rides a stair ramp without oscillation: monotone, small lag, no overshoot at the top', () => {
    const speed = 3.6 * (0.18 / 0.35); // walking speed times the ramp slope, m/s
    const ramp = (t: number) => Math.min(1.8, speed * t);
    for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
      const s = { y: 0, v: 0 }, ys = run(s, ramp, 2.5, dt, 0.4);
      for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThanOrEqual(ys[i - 1] - 1e-12); // never steps back = no bobbing
      expect(Math.max(...ys)).toBeLessThanOrEqual(1.8 + 1e-9);
      const mid = Math.floor(ys.length * 0.12), t = (mid + 1) * dt;
      expect(ramp(t) - ys[mid]).toBeLessThan(0.3); expect(ramp(t) - ys[mid]).toBeGreaterThanOrEqual(0); // follows closely, never ahead
      expect(s.y).toBeGreaterThan(1.79);
    }
  });
  it('a target that stays put leaves y put', () => {
    const s = { y: 3.3, v: 0 }; run(s, () => 3.3, 1, 1 / 60);
    expect(s.y).toBe(3.3); expect(s.v).toBe(0);
  });
  it('gives about the same answer at any frame rate', () => {
    const a = { y: 0, v: 0 }, b = { y: 0, v: 0 };
    run(a, () => 1, 0.2, 1 / 30); run(b, () => 1, 0.2, 1 / 240);
    expect(Math.abs(a.y - b.y)).toBeLessThan(0.03);
  });
  it('a zero or huge dt does not blow up', () => {
    const s = { y: 0, v: 0 };
    smoothY(s, 2, Y_SMOOTH_TIME, 0); expect(s.y).toBe(0);
    smoothY(s, 2, Y_SMOOTH_TIME, 10); expect(s.y).toBeLessThanOrEqual(2); expect(Number.isFinite(s.y)).toBe(true);
  });
});
