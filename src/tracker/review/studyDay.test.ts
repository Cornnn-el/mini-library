import { describe, expect, it } from 'vitest';
import { studyDayEnd, studyDayKey, studyDayStart } from './studyDay';

const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('study day with 04:00 rollover', () => {
  it('03:30 still belongs to the previous day', () => {
    expect(studyDayKey(at(2026, 3, 10, 3, 30), 4)).toBe('2026-03-09');
  });
  it('04:00 starts the new day', () => {
    expect(studyDayKey(at(2026, 3, 10, 4, 0), 4)).toBe('2026-03-10');
  });
  it('gives the range [04:00, next 04:00)', () => {
    const now = at(2026, 3, 10, 15, 0);
    expect(studyDayStart(now, 4)).toBe(at(2026, 3, 10, 4));
    expect(studyDayEnd(now, 4)).toBe(at(2026, 3, 11, 4));
    const late = at(2026, 3, 11, 1, 0);
    expect(studyDayStart(late, 4)).toBe(at(2026, 3, 10, 4));
  });
  it('rollover 0 is plain midnight and works across month ends', () => {
    expect(studyDayKey(at(2026, 1, 31, 23, 59), 0)).toBe('2026-01-31');
    expect(studyDayEnd(at(2026, 1, 31, 23, 59), 0)).toBe(at(2026, 2, 1, 0));
  });
});
