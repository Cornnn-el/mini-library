import { describe, expect, it } from 'vitest';
import { FP_EYE_HEIGHT, FP_FORWARD } from '../config';
import { applyLookDrag, bodyFacing, clampLookPitch, easeBlend, eyePosition, lookDirection, moveVector, stepBlend } from './firstPerson';

describe('look direction', () => {
  it('yaw 0, pitch 0 looks north (-z)', () => {
    const d = lookDirection(0, 0);
    expect(d.x).toBeCloseTo(0, 9); expect(d.y).toBeCloseTo(0, 9); expect(d.z).toBeCloseTo(-1, 9);
  });
  it('turning yaw by -90 degrees looks east, +90 looks west (same sign as the orbit drag)', () => {
    expect(lookDirection(-Math.PI / 2, 0).x).toBeCloseTo(1, 9);
    expect(lookDirection(Math.PI / 2, 0).x).toBeCloseTo(-1, 9);
  });
  it('positive pitch looks up and the vector stays unit length', () => {
    const d = lookDirection(0.7, 0.5);
    expect(d.y).toBeCloseTo(Math.sin(0.5), 9);
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9);
  });
});

describe('movement relative to the view yaw', () => {
  it('W goes where the view looks, S the opposite, D to the right', () => {
    const w = moveVector(0.9, 1, 0), look = lookDirection(0.9, 0);
    expect(w.x).toBeCloseTo(look.x, 9); expect(w.z).toBeCloseTo(look.z, 9);
    const s = moveVector(0.9, -1, 0);
    expect(s.x).toBeCloseTo(-look.x, 9);
    const d = moveVector(0, 0, 1);
    expect(d.x).toBeCloseTo(1, 9); expect(d.z).toBeCloseTo(0, 9);
  });
  it('diagonals are normalized and idle is zero', () => {
    const m = moveVector(0.3, 1, 1);
    expect(Math.hypot(m.x, m.z)).toBeCloseTo(1, 9);
    expect(moveVector(0.3, 0, 0)).toEqual({ x: 0, z: 0 });
  });
  it('strafing does not change the body facing, which depends on the yaw only', () => {
    expect(bodyFacing(0.4)).toBe(bodyFacing(0.4));
    // model faces +z at facing 0; looking north (yaw 0) means facing pi
    expect(Math.cos(bodyFacing(0))).toBeCloseTo(-1, 9);
    const f = bodyFacing(1.1), look = lookDirection(1.1, 0);
    expect(Math.sin(f)).toBeCloseTo(look.x, 9); expect(Math.cos(f)).toBeCloseTo(look.z, 9);
  });
});

describe('pitch', () => {
  it('clamps to +-80 degrees', () => {
    const lim = (80 * Math.PI) / 180;
    expect(clampLookPitch(3)).toBeCloseTo(lim, 9);
    expect(clampLookPitch(-3)).toBeCloseTo(-lim, 9);
    expect(clampLookPitch(0.2)).toBe(0.2);
  });
  it('dragging right turns right, dragging down looks down, and pitch stays clamped', () => {
    const s = { yaw: 0, pitch: 0 };
    applyLookDrag(s, 100, 0, 0.005, 0.004);
    expect(lookDirection(s.yaw, 0).x).toBeGreaterThan(0.4);
    applyLookDrag(s, 0, 100, 0.005, 0.004);
    expect(s.pitch).toBeLessThan(0);
    applyLookDrag(s, 0, 100000, 0.005, 0.004);
    expect(s.pitch).toBeCloseTo(-(80 * Math.PI) / 180, 9);
  });
});

describe('eye position', () => {
  it('is at eye height, slightly in front of the body along the view', () => {
    const e = eyePosition(10, 20, 0);
    expect(e.y).toBe(FP_EYE_HEIGHT);
    expect(e.x).toBeCloseTo(10, 9); expect(e.z).toBeCloseTo(20 - FP_FORWARD, 9);
  });
});

describe('mode blend', () => {
  it('eases to the target over about 0.25 s and never overshoots', () => {
    let b = 0, t = 0;
    while (b < 1 && t < 1) { b = stepBlend(b, 1, 1 / 60, false); t += 1 / 60; expect(b).toBeLessThanOrEqual(1); }
    expect(t).toBeGreaterThan(0.22); expect(t).toBeLessThan(0.3);
    expect(stepBlend(1, 0, 1 / 60, false)).toBeLessThan(1);
  });
  it('is instant with reduced motion', () => {
    expect(stepBlend(0, 1, 1 / 60, true)).toBe(1);
    expect(stepBlend(1, 0, 1 / 60, true)).toBe(0);
  });
  it('the ease curve is monotonic from 0 to 1 with zero slope at the ends', () => {
    expect(easeBlend(0)).toBe(0); expect(easeBlend(1)).toBe(1);
    let prev = 0;
    for (let i = 1; i <= 20; i++) { const v = easeBlend(i / 20); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
    expect(easeBlend(0.05)).toBeLessThan(0.05);
  });

  it('stays put once the target is reached (no dithering at rest)', () => {
    let b = 1;
    for (let i = 0; i < 31; i++) { b = stepBlend(b, 1, 0.05, false); expect(b).toBe(1); }
    let c = 0;
    for (let i = 0; i < 31; i++) { c = stepBlend(c, 0, 0.05, false); expect(c).toBe(0); }
  });
});
