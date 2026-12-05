import { describe, expect, it } from 'vitest';
import { makePchip } from './pchip';

describe('pchip (monotone cubic along arc length)', () => {
  const f = makePchip([{ s: 0, y: 5 }, { s: 10, y: 5 }, { s: 14, y: 3 }, { s: 30, y: 3 }]);
  it('passes through every control point', () => {
    expect(f(0)).toBeCloseTo(5, 9); expect(f(10)).toBeCloseTo(5, 9); expect(f(14)).toBeCloseTo(3, 9); expect(f(30)).toBeCloseTo(3, 9);
  });
  it('stays flat on flat runs and never overshoots', () => {
    for (let s = 0; s <= 10; s += 0.5) expect(f(s)).toBeCloseTo(5, 9);
    for (let s = 14; s <= 30; s += 0.5) expect(f(s)).toBeCloseTo(3, 9);
    for (let s = 10; s <= 14; s += 0.1) { expect(f(s)).toBeLessThanOrEqual(5 + 1e-9); expect(f(s)).toBeGreaterThanOrEqual(3 - 1e-9); }
  });
  it('is monotone where the data is', () => {
    let prev = f(10);
    for (let s = 10.1; s <= 14; s += 0.1) { expect(f(s)).toBeLessThanOrEqual(prev + 1e-9); prev = f(s); }
  });
  it('holds the end values outside the range', () => { expect(f(-3)).toBe(5); expect(f(99)).toBe(3); });
  it('one point is a constant, no points throws', () => {
    expect(makePchip([{ s: 2, y: 7 }])(100)).toBe(7);
    expect(() => makePchip([])).toThrow();
  });
});
