/** Small allocation-free helpers for the sea effects: wake foam, splash particles, bird paths, compass arrow. */
import type { CompassEntry } from './compass';

/** Ring buffer of foam puffs dropped behind the boat. All arrays are allocated once. */
export class Wake {
  x: Float32Array; z: Float32Array; heading: Float32Array; amp: Float32Array; age: Float32Array;
  private head = 0; private acc = 0;
  constructor(readonly n: number, private interval: number, private life: number, private base: number, private growth = 2.2, private minSpeed = 0.8) {
    this.x = new Float32Array(n); this.z = new Float32Array(n); this.heading = new Float32Array(n); this.amp = new Float32Array(n);
    this.age = new Float32Array(n).fill(Infinity);
  }
  update(dt: number, bx: number, bz: number, heading: number, speed: number) {
    for (let i = 0; i < this.n; i++) if (this.age[i] < this.life) this.age[i] += dt;
    this.acc += dt;
    if (speed > this.minSpeed && this.acc >= this.interval) {
      this.acc = 0;
      const i = this.head; this.head = (i + 1) % this.n;
      this.x[i] = bx; this.z[i] = bz; this.heading[i] = heading; this.amp[i] = Math.min(1, speed / 9); this.age[i] = 0;
    }
  }
  alive() { let c = 0; for (let i = 0; i < this.n; i++) if (this.age[i] < this.life) c++; return c; }
  size(i: number) { return this.base + this.growth * Math.min(this.age[i], this.life); }
  /** 0..1: quick fade in, slow fade out. */
  alpha(i: number) {
    const a = this.age[i];
    if (!(a < this.life)) return 0;
    const t = a / this.life;
    return this.amp[i] * Math.min(1, a * 8) * (1 - t) * (1 - t);
  }
}

/** Fixed pool of point particles with gravity. */
export class Particles {
  x: Float32Array; y: Float32Array; z: Float32Array; vx: Float32Array; vy: Float32Array; vz: Float32Array; life: Float32Array; age: Float32Array;
  private head = 0;
  constructor(readonly n: number, private gravity = 9) {
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n); this.vz = new Float32Array(n);
    this.life = new Float32Array(n); this.age = new Float32Array(n).fill(Infinity);
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number) {
    const i = this.head; this.head = (i + 1) % this.n;
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz; this.life[i] = life; this.age[i] = 0;
  }
  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (!(this.age[i] < this.life[i])) continue;
      this.age[i] += dt; this.vy[i] -= this.gravity * dt;
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt; this.z[i] += this.vz[i] * dt;
    }
  }
  alive() { let c = 0; for (let i = 0; i < this.n; i++) if (this.age[i] < this.life[i]) c++; return c; }
  alpha(i: number) { return this.age[i] < this.life[i] ? 1 - this.age[i] / this.life[i] : 0; }
}

/** Where bird `i` is at time `t`, circling above an island (center in world meters). Writes into `out`. */
export function birdPose(i: number, t: number, c: { x: number; z: number }, out: { x: number; y: number; z: number; heading: number }) {
  const r = 34 + (i % 4) * 9, w = (0.16 + (i % 3) * 0.035) * (i % 2 ? -1 : 1), a = t * w + i * 2.4;
  out.x = c.x + Math.cos(a) * r; out.z = c.z + Math.sin(a) * r;
  out.y = 52 + (i % 5) * 7 + Math.sin(t * 0.3 + i) * 3;
  out.heading = Math.atan2(-Math.sin(a) * Math.sign(w), Math.cos(a) * Math.sign(w)); // tangent of the circle
  return out;
}

/** The nearest dock as an arrow, only when every dock is farther than `farM`. */
export function nearestArrow(entries: readonly CompassEntry[], farM: number): CompassEntry | null {
  if (!entries.length) return null;
  let n = entries[0];
  for (const e of entries) if (e.distance < n.distance) n = e;
  return n.distance > farM ? n : null;
}
