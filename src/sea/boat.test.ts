import { describe, expect, it } from 'vitest';
import { BOAT, SEA } from '../config';
import { applySoftBoundary, collideShores, forwardOf, inDockZone, nearestDockZone, newBoat, stepBoat, type Boat, type Input } from './boat';

const none: Input = { throttle: 0, steer: 0, boost: false };
const run = (b: Boat, input: Input, secs: number, dt = 1 / 60) => { for (let t = 0; t < secs; t += dt) stepBoat(b, input, dt); return b; };
const speedOf = (b: Boat) => Math.hypot(b.vx, b.vz);
const fwdSpeed = (b: Boat) => { const f = forwardOf(b.heading); return b.vx * f.x + b.vz * f.z; };

describe('boat physics', () => {
  it('accelerates at about BOAT.accel and caps at max speed', () => {
    const b = newBoat(0, 0, 0);
    run(b, { throttle: 1, steer: 0, boost: false }, 1);
    expect(fwdSpeed(b)).toBeGreaterThan(BOAT.accel * 0.8);
    expect(fwdSpeed(b)).toBeLessThanOrEqual(BOAT.accel * 1.02);
    run(b, { throttle: 1, steer: 0, boost: false }, 10);
    expect(fwdSpeed(b)).toBeCloseTo(BOAT.maxSpeed, 1);
  });
  it('boost raises the cap to the boost speed, and letting go falls back to max speed', () => {
    const b = newBoat(0, 0, 0);
    run(b, { throttle: 1, steer: 0, boost: true }, 12);
    expect(fwdSpeed(b)).toBeCloseTo(BOAT.boostSpeed, 1);
    run(b, { throttle: 1, steer: 0, boost: false }, 8);
    expect(fwdSpeed(b)).toBeCloseTo(BOAT.maxSpeed, 1);
  });
  it('reverse is slower than forward', () => {
    const b = newBoat(0, 0, 0);
    run(b, { throttle: -1, steer: 0, boost: false }, 10);
    expect(fwdSpeed(b)).toBeCloseTo(-BOAT.reverseSpeed, 1);
    expect(BOAT.reverseSpeed).toBeLessThan(BOAT.maxSpeed);
  });
  it('drag: with no throttle the boat coasts and slows down but keeps momentum for a while', () => {
    const b = newBoat(0, 0, 0);
    run(b, { throttle: 1, steer: 0, boost: false }, 8);
    const v0 = speedOf(b);
    run(b, none, 1);
    expect(speedOf(b)).toBeLessThan(v0);
    expect(speedOf(b)).toBeGreaterThan(v0 * 0.4);
    run(b, none, 20);
    expect(speedOf(b)).toBeLessThan(0.1);
  });
  it('turn rate grows with speed, with a slow pivot at rest', () => {
    const rate = (throttle: number, warm: number) => {
      const b = newBoat(0, 0, 0);
      run(b, { throttle, steer: 0, boost: false }, warm);
      const h0 = b.heading; run(b, { throttle, steer: 1, boost: false }, 1.5);
      return Math.abs(b.heading - h0) / 1.5;
    };
    const rest = rate(0, 0), fast = rate(1, 8);
    expect(rest).toBeGreaterThan(0.2);
    expect(rest).toBeLessThan(BOAT.turnRest * 1.05);
    expect(fast).toBeGreaterThan(rest * 1.8);
    expect(fast).toBeLessThanOrEqual(BOAT.turnFast * 1.02);
  });
  it('D turns right (towards east when facing north) and A turns left', () => {
    const b = newBoat(0, 0, Math.PI); // facing north: forward = (0,-1)
    run(b, { throttle: 1, steer: 1, boost: false }, 1);
    expect(forwardOf(b.heading).x).toBeGreaterThan(0.1);
    const c = newBoat(0, 0, Math.PI); run(c, { throttle: 1, steer: -1, boost: false }, 1);
    expect(forwardOf(c.heading).x).toBeLessThan(-0.1);
  });
  it('the turn rate follows the keys with momentum, not instantly', () => {
    const b = newBoat(0, 0, 0);
    run(b, { throttle: 1, steer: 0, boost: false }, 4);
    stepBoat(b, { throttle: 1, steer: 1, boost: false }, 1 / 60);
    expect(Math.abs(b.yawRate)).toBeLessThan(0.2);
  });
  it('drift damping: sideways speed dies out while the boat keeps heading where it points', () => {
    const b = newBoat(0, 0, 0);
    const f = forwardOf(b.heading);
    b.vx = -f.z * 6; b.vz = f.x * 6; // pure sideways slide
    run(b, none, 1.5);
    const side = Math.abs(b.vx * -f.z + b.vz * f.x);
    expect(side).toBeLessThan(6 * 0.1);
  });
  it('keeps roll and pitch hints small and signed by the turn', () => {
    const b = newBoat(0, 0, 0);
    run(b, { throttle: 1, steer: 1, boost: false }, 3);
    expect(Math.abs(b.roll)).toBeGreaterThan(0.005);
    expect(Math.abs(b.roll)).toBeLessThan(0.3);
  });
});

describe('shore circles', () => {
  const shores = [{ x: 0, z: 0, r: 50 }];
  it('pushes the boat out so it never overlaps the shore', () => {
    const b = newBoat(40, 0, 0); b.vx = 5;
    collideShores(b, shores, BOAT.radius);
    expect(Math.hypot(b.x, b.z)).toBeGreaterThanOrEqual(50 + BOAT.radius - 1e-6);
  });
  it('slides along the shore: the sideways part of the speed survives, the inward part is removed', () => {
    const b = newBoat(51, 0, 0); b.vx = -4; b.vz = 3;
    collideShores(b, shores, BOAT.radius);
    expect(b.vx).toBeGreaterThanOrEqual(-1e-9);
    expect(b.vz).toBeCloseTo(3, 5);
  });
  it('driving straight at an island for a long time never gets the boat on the beach', () => {
    const b = newBoat(120, 5, Math.atan2(-1, 0)); // facing -x, towards the island
    let min = 1e9;
    for (let i = 0; i < 60 * 40; i++) { stepBoat(b, { throttle: 1, steer: 0, boost: true }, 1 / 60); collideShores(b, shores, BOAT.radius); min = Math.min(min, Math.hypot(b.x, b.z)); }
    expect(min).toBeGreaterThanOrEqual(50 + BOAT.radius - 1e-6);
  });
  it('a huge time step cannot tunnel through (the circle is a projection, not a sweep)', () => {
    const b = newBoat(10, 0, Math.PI / 2); b.vx = 800; // a huge step left the boat deep inside the circle
    collideShores(b, shores, BOAT.radius);
    expect(Math.hypot(b.x, b.z)).toBeGreaterThanOrEqual(51.8 - 1e-6);
  });
  it('resolves several circles at once', () => {
    const b = newBoat(0, 0, 0);
    collideShores(b, [{ x: 1, z: 0, r: 3 }, { x: -1, z: 0, r: 3 }], BOAT.radius);
    for (const s of [{ x: 1, z: 0, r: 3 }, { x: -1, z: 0, r: 3 }]) expect(Math.hypot(b.x - s.x, b.z - s.z)).toBeGreaterThan(s.r + BOAT.radius - 0.5);
  });
});

describe('soft boundary', () => {
  it('does nothing inside the soft limit', () => {
    const b = newBoat(SEA.softLimit - 10, 0, 0); b.vx = 5;
    applySoftBoundary(b, 1 / 60);
    expect(b.vx).toBe(5);
  });
  it('slows the boat beyond the soft limit and pushes it gently back', () => {
    const b = newBoat(SEA.softLimit + 30, 0, 0); b.vx = 9;
    applySoftBoundary(b, 1 / 60);
    expect(b.vx).toBeLessThan(9);
    const c = newBoat(SEA.hardLimit - 5, 0, 0); c.vx = 0;
    for (let i = 0; i < 120; i++) applySoftBoundary(c, 1 / 60);
    expect(c.vx).toBeLessThan(0);
  });
  it('sailing straight out for a long time never leaves the hard limit, and the speed drops on the way', () => {
    const b = newBoat(300, 0, Math.PI / 2); // heading +x, outwards
    let maxR = 0, speedAtEdge = 99;
    for (let i = 0; i < 60 * 120; i++) {
      stepBoat(b, { throttle: 1, steer: 0, boost: true }, 1 / 60); applySoftBoundary(b, 1 / 60);
      const r = Math.hypot(b.x, b.z); maxR = Math.max(maxR, r);
      if (r > SEA.softLimit + 20) speedAtEdge = Math.min(speedAtEdge, Math.hypot(b.vx, b.vz));
    }
    expect(maxR).toBeLessThanOrEqual(SEA.hardLimit + 1e-6);
    expect(speedAtEdge).toBeLessThan(BOAT.boostSpeed * 0.5); // it got far enough to be slowed, and was
  });
  it('is smooth: speed does not fall off a cliff in one step', () => {
    const b = newBoat(SEA.softLimit + 1, 0, 0); b.vx = 14;
    applySoftBoundary(b, 1 / 60);
    expect(b.vx).toBeGreaterThan(13);
  });
});

describe('dock zones', () => {
  const zones = [{ id: 'a', name: 'A', x: 100, z: 0, r: 7 }, { id: 'b', name: 'B', x: 0, z: 100, r: 7 }];
  it('detects the boat inside a zone, and not outside it', () => {
    expect(inDockZone({ x: 103, z: 2 }, zones[0])).toBe(true);
    expect(inDockZone({ x: 108, z: 0 }, zones[0])).toBe(false);
  });
  it('picks the zone the boat is in, or null at open sea', () => {
    expect(nearestDockZone({ x: 99, z: 1 }, zones)?.id).toBe('a');
    expect(nearestDockZone({ x: 50, z: 50 }, zones)).toBeNull();
  });
});
