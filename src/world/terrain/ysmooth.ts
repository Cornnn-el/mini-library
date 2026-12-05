export interface YState { y: number; v: number }

/**
 * Critically damped follow toward `target` (the classic smooth-damp). Fast but never springy: on a ramp the height lags
 * a little behind and never steps back, so stairs do not bob. Never overshoots the target.
 */
export function smoothY(s: YState, target: number, smoothTime: number, dt: number): number {
  if (dt <= 0) return s.y;
  const omega = 2 / Math.max(1e-4, smoothTime), x = omega * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const from = s.y, change = from - target, temp = (s.v + omega * change) * dt;
  s.v = (s.v - omega * temp) * e;
  let out = target + (change + temp) * e;
  if (target - from > 0 === out > target) { out = target; s.v = 0; } // passed the target within this step: stop on it
  s.y = out;
  return out;
}
