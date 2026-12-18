import { describe, expect, it } from 'vitest';
import { addMonths, growthSeries, growthTiles, newWordsPerWeek, wordDayCounts } from './growth';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const TODAY = '2026-03-12'; // a Thursday
const days = new Map([['2025-11-20', 5], ['2026-01-10', 3], ['2026-03-08', 4], ['2026-03-10', 2], ['2026-03-12', 1]]);

describe('wordDayCounts', () => {
  it('counts words per study day: a word added at 01:00 belongs to the day before (rollover 04:00)', () => {
    const m = wordDayCounts([at(2026, 3, 1, 10), at(2026, 3, 1, 15), at(2026, 3, 2, 1)], 4);
    expect([...m]).toEqual([['2026-03-01', 3]]);
  });
});

describe('addMonths', () => {
  it('clamps to the end of a shorter month', () => {
    expect(addMonths('2026-05-31', -3)).toBe('2026-02-28');
    expect(addMonths('2026-03-12', -12)).toBe('2025-03-12');
    expect(addMonths('2026-01-15', -2)).toBe('2025-11-15');
  });
});

describe('growthSeries', () => {
  it('3 months: starts with the words that already existed, then accumulates per day', () => {
    const g = growthSeries(days, TODAY, '3m');
    expect(g.start).toBe('2025-12-12');
    expect(g.points).toHaveLength(91);
    expect(g.points[0]).toEqual({ key: '2025-12-12', total: 5 });
    expect(g.points.find((p) => p.key === '2026-01-10')!.total).toBe(8);
    expect(g.points.find((p) => p.key === '2026-03-08')!.total).toBe(12);
    expect(g.points.at(-1)).toEqual({ key: TODAY, total: 15 });
  });
  it('12 months starts at 0 when no word is older, and all starts on the first word', () => {
    const y = growthSeries(days, TODAY, '12m');
    expect(y.start).toBe('2025-03-12'); expect(y.points[0].total).toBe(0); expect(y.points.at(-1)!.total).toBe(15);
    const all = growthSeries(days, TODAY, 'all');
    expect(all.start).toBe('2025-11-20'); expect(all.points).toHaveLength(113); expect(all.points[0].total).toBe(5);
  });
  it('no words: a flat zero line, and "all" is a single point (never an empty axis)', () => {
    expect(growthSeries(new Map(), TODAY, '3m').points.every((p) => p.total === 0)).toBe(true);
    expect(growthSeries(new Map(), TODAY, 'all').points).toEqual([{ key: TODAY, total: 0 }]);
  });
});

describe('growthTiles', () => {
  it('total, this week (since Monday) and this month', () => {
    expect(growthTiles(days, TODAY)).toEqual({ total: 15, week: 3, month: 7 });
  });
  it('empty data gives zeros', () => { expect(growthTiles(new Map(), TODAY)).toEqual({ total: 0, week: 0, month: 0 }); });
});

describe('newWordsPerWeek', () => {
  it('12 Monday-start weeks, the last one is the current week', () => {
    const w = newWordsPerWeek(days, TODAY);
    expect(w.weeks).toHaveLength(12);
    expect(w.weeks.at(-1)).toEqual({ week: '2026-03-09', count: 3 });
    expect(w.weeks.at(-2)).toEqual({ week: '2026-03-02', count: 4 }); // Sunday 03-08 closes the previous week
    expect(w.weeks[0].week).toBe('2025-12-22');
  });
  it('the average is taken over the completed weeks only', () => {
    const w = newWordsPerWeek(days, TODAY);
    expect(w.average).toBeCloseTo((4 + 3 /* 2026-01-05 week holds 01-10 */) / 11, 10);
  });
  it('with only the current week the line sits at 0 (nothing completed yet), with nothing it is 0', () => {
    const only = newWordsPerWeek(new Map([['2026-03-11', 6]]), TODAY);
    expect(only.weeks.at(-1)!.count).toBe(6); expect(only.average).toBe(0);
    expect(newWordsPerWeek(new Map(), TODAY).average).toBe(0);
  });
});
