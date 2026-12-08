import { describe, expect, it } from 'vitest';
import { SEA_FX } from '../config';
import { Particles, Wake, birdPose, nearestArrow } from './fx';

describe('Wake', () => {
  it('drops foam puffs behind a moving boat at a steady interval, and none while it is still', () => {
    const w = new Wake(10, 0.2, 2, 1);
    for (let t = 0; t < 1; t += 0.05) w.update(0.05, t * 5, 0, 0, 5);
    expect(w.alive()).toBeGreaterThanOrEqual(4);
    expect(w.alive()).toBeLessThanOrEqual(6);
    const idle = new Wake(10, 0.2, 2, 1);
    for (let t = 0; t < 2; t += 0.05) idle.update(0.05, 0, 0, 0, 0.1);
    expect(idle.alive()).toBe(0);
  });
  it('puffs grow and fade, and are gone after their life', () => {
    const w = new Wake(4, 0.1, 1, 0.5);
    w.update(0.1, 1, 2, 0, 5);
    expect(w.size(0)).toBeCloseTo(0.5, 5);
    w.update(0.5, 1, 2, 0, 0);
    expect(w.size(0)).toBeGreaterThan(0.5);
    expect(w.alpha(0)).toBeLessThan(1);
    w.update(1, 1, 2, 0, 0);
    expect(w.alive()).toBe(0);
    expect(w.alpha(0)).toBe(0);
  });
  it('reuses its slots: a long trip never holds more than its capacity', () => {
    const w = new Wake(6, 0.05, 5, 1);
    for (let t = 0; t < 10; t += 0.05) w.update(0.05, t, 0, 0, 8);
    expect(w.alive()).toBe(6);
  });
});

describe('Particles', () => {
  it('fall under gravity and die after their life', () => {
    const p = new Particles(4);
    p.emit(0, 1, 0, 1, 3, 0, 0.5);
    p.update(0.25);
    expect(p.y[0]).toBeGreaterThan(1);
    p.update(0.5);
    expect(p.alive()).toBe(0);
  });
  it('overwrites the oldest particle when the pool is full', () => {
    const p = new Particles(2);
    p.emit(1, 0, 0, 0, 0, 0, 5); p.emit(2, 0, 0, 0, 0, 0, 5); p.emit(3, 0, 0, 0, 0, 0, 5);
    expect(p.alive()).toBe(2);
    expect([p.x[0], p.x[1]].sort()).toEqual([2, 3]);
  });
});

describe('birdPose', () => {
  it('circles the island center at a fixed radius and a height above the hill', () => {
    const o = { x: 0, y: 0, z: 0, heading: 0 };
    const c = { x: 100, z: -50 };
    for (let t = 0; t < 30; t += 1.3) {
      birdPose(3, t, c, o);
      const r = Math.hypot(o.x - c.x, o.z - c.z);
      expect(r).toBeGreaterThan(20);
      expect(r).toBeLessThan(80);
      expect(o.y).toBeGreaterThan(30);
      expect(o.y).toBeLessThan(110);
    }
  });
  it('moves smoothly (no jumps between frames) and gives each bird its own path', () => {
    const a = { x: 0, y: 0, z: 0, heading: 0 }, b = { ...a };
    birdPose(1, 5, { x: 0, z: 0 }, a); birdPose(1, 5.016, { x: 0, z: 0 }, b);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1);
    birdPose(2, 5, { x: 0, z: 0 }, b);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1);
  });
});

describe('nearestArrow', () => {
  const e = (name: string, distance: number, bearing: number) => ({ id: name, name, distance, bearing });
  it('is null near an island', () => {
    expect(nearestArrow([e('a', SEA_FX.compassArrowFarM - 1, 0.3)], SEA_FX.compassArrowFarM)).toBeNull();
  });
  it('points at the nearest dock when everything is far, and says how far', () => {
    const r = nearestArrow([e('a', 300, 2), e('b', 200, -1)], 160)!;
    expect(r.name).toBe('b');
    expect(r.distance).toBe(200);
    expect(r.bearing).toBe(-1);
  });
  it('is null with no docks at all', () => expect(nearestArrow([], 160)).toBeNull());
});
