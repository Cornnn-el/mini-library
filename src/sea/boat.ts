import { BOAT, SEA } from '../config';

/** Arcade boat: a velocity vector, a heading and a smoothed turn rate. No physics engine. */
export interface Boat {
  x: number; z: number;
  /** Radians. Forward is (sin heading, cos heading), like the character model at rotation.y = heading. */
  heading: number;
  vx: number; vz: number;
  yawRate: number;
  /** Visual lean from turning, radians. Waves add to it in the scene, not here. */
  roll: number;
}
export interface Input { throttle: number; steer: number; boost: boolean }

export const newBoat = (x = 0, z = 0, heading = 0): Boat => ({ x, z, heading, vx: 0, vz: 0, yawRate: 0, roll: 0 });
export const forwardOf = (h: number) => ({ x: Math.sin(h), z: Math.cos(h) });

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function stepBoat(b: Boat, input: Input, dt: number) {
  const t = clamp(input.throttle, -1, 1), steer = clamp(input.steer, -1, 1);
  // Turn: slow pivot at rest, quicker the faster the boat moves. D (steer +1) turns right, which lowers the heading.
  let f = forwardOf(b.heading);
  const s0 = b.vx * f.x + b.vz * f.z;
  const rate = BOAT.turnRest + (BOAT.turnFast - BOAT.turnRest) * clamp(Math.abs(s0) / BOAT.turnFullAt, 0, 1);
  b.yawRate += (-steer * rate - b.yawRate) * (1 - Math.exp(-BOAT.yawSmooth * dt));
  b.heading += b.yawRate * dt;
  b.roll = clamp(b.yawRate * s0 * 0.015, -0.3, 0.3);

  // Split the velocity into along-keel and sideways parts of the NEW heading.
  f = forwardOf(b.heading);
  let s = b.vx * f.x + b.vz * f.z;
  let l = b.vx * f.z - b.vz * f.x; // right-hand side
  if (t > 0) {
    const top = input.boost ? BOAT.boostSpeed : BOAT.maxSpeed;
    s = s < top ? Math.min(top, s + BOAT.accel * dt) : Math.max(top, s - 3 * dt); // easing back from boost
  } else if (t < 0) {
    s = Math.max(-BOAT.reverseSpeed, s - BOAT.accel * dt);
  } else {
    s *= Math.exp(-BOAT.drag * dt);
    if (Math.abs(s) < 0.03) s = 0;
  }
  l *= Math.exp(-BOAT.lateralDamp * dt);
  b.vx = f.x * s + f.z * l;
  b.vz = f.z * s - f.x * l;
  b.x += b.vx * dt;
  b.z += b.vz * dt;
}

export interface Circle { x: number; z: number; r: number }

/** Push the boat (a circle of `radius`) out of every shore circle and drop the speed that points into it, so it slides. */
export function collideShores(b: Boat, shores: readonly Circle[], radius: number) {
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    for (const c of shores) {
      let dx = b.x - c.x, dz = b.z - c.z;
      const d = Math.hypot(dx, dz), min = c.r + radius;
      if (d >= min) continue;
      if (d < 1e-6) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
      b.x = c.x + dx * min; b.z = c.z + dz * min;
      const vn = b.vx * dx + b.vz * dz;
      if (vn < 0) { b.vx -= dx * vn; b.vz -= dz * vn; }
      hit = true;
    }
    if (!hit) break;
  }
}

/** Far out the sea gets thick with fog: the boat slows, is pushed back, and can never pass `hardLimit`. */
export function applySoftBoundary(b: Boat, dt: number) {
  const r = Math.hypot(b.x, b.z);
  if (r <= SEA.softLimit) return;
  const t = clamp((r - SEA.softLimit) / (SEA.hardLimit - SEA.softLimit), 0, 1.2);
  const nx = b.x / r, nz = b.z / r;
  const vo = b.vx * nx + b.vz * nz;
  const out = vo > 0 ? vo * (1 - Math.exp(-6 * t * dt)) : 0; // damp the outward part
  const push = 6 * t * dt;                                   // and lean inwards
  b.vx -= nx * (out + push); b.vz -= nz * (out + push);
  if (r > SEA.hardLimit) {
    b.x = nx * SEA.hardLimit; b.z = nz * SEA.hardLimit;
    const o = b.vx * nx + b.vz * nz;
    if (o > 0) { b.vx -= nx * o; b.vz -= nz * o; }
  }
}

export interface DockZone { id: string; name: string; x: number; z: number; r: number }
export const inDockZone = (p: { x: number; z: number }, z: { x: number; z: number; r: number }) => Math.hypot(p.x - z.x, p.z - z.z) <= z.r;
/** The dock zone the boat is in, or null. */
export function nearestDockZone<T extends { x: number; z: number; r: number }>(p: { x: number; z: number }, zones: readonly T[]): T | null {
  let best: T | null = null, bd = Infinity;
  for (const z of zones) { const d = Math.hypot(p.x - z.x, p.z - z.z); if (d <= z.r && d < bd) { best = z; bd = d; } }
  return best;
}
