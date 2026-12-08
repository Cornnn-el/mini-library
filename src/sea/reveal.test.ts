import { describe, expect, it } from 'vitest';
import { newlyVisible, revealProgress } from './reveal';

describe('revealProgress', () => {
  it('is 0 at the start, 1 after the duration, and eased in between', () => {
    expect(revealProgress(10, 10, 2)).toBe(0);
    expect(revealProgress(12, 10, 2)).toBe(1);
    expect(revealProgress(99, 10, 2)).toBe(1);
    expect(revealProgress(11, 10, 2)).toBeCloseTo(0.5, 5);
    expect(revealProgress(10.5, 10, 2)).toBeGreaterThan(0);
    expect(revealProgress(10.5, 10, 2)).toBeLessThan(0.25);
  });
  it('is 0 before the start and with a zero duration it jumps to 1', () => {
    expect(revealProgress(9, 10, 2)).toBe(0);
    expect(revealProgress(10, 10, 0)).toBe(1);
  });
});

describe('newlyVisible', () => {
  const r = (id: string, o: { archived?: boolean; slot?: number } = {}) => ({ id, archived: false, slot: 0, ...o });
  it('lists open slotted islands that were not there before', () => {
    expect(newlyVisible(new Set(['a']), [r('a'), r('b', { slot: 1 })])).toEqual(['b']);
  });
  it('ignores archived islands and islands without a slot', () => {
    expect(newlyVisible(new Set(), [r('a', { archived: true }), r('b', { slot: undefined })])).toEqual([]);
  });
  it('lists an island that comes back from the archive', () => {
    expect(newlyVisible(new Set(), [r('a')])).toEqual(['a']);
  });
});
