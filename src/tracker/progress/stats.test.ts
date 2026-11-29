import { describe, expect, it } from 'vitest';
import { addDays, addToActivity, computeStreak, dayMinutes, heatLevel, lastNDays, rankWeak, weekdayMon0, type Activity } from './stats';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('date keys', () => {
  it('addDays crosses month and year ends', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  });
  it('lastNDays ends today, oldest first', () => {
    expect(lastNDays('2026-03-03', 3)).toEqual(['2026-03-01', '2026-03-02', '2026-03-03']);
  });
  it('weekdayMon0: Monday is 0, Sunday is 6', () => {
    expect(weekdayMon0('2026-03-09')).toBe(0); // a Monday
    expect(weekdayMon0('2026-03-15')).toBe(6);
  });
});

describe('addToActivity uses the rollover hour', () => {
  it('a 01:30 session counts for the previous study day, and 04:00 for the new one', () => {
    const a: Activity = new Map();
    addToActivity(a, { ts: at(2026, 3, 10, 23, 50), ms: 4000, rating: 3 }, 4);
    addToActivity(a, { ts: at(2026, 3, 11, 1, 30), ms: 6000, rating: 1 }, 4);
    addToActivity(a, { ts: at(2026, 3, 11, 4, 0), ms: 1000, rating: 4 }, 4);
    expect(a.get('2026-03-10')).toEqual({ reviews: 2, ms: 10000, passed: 1 });
    expect(a.get('2026-03-11')).toEqual({ reviews: 1, ms: 1000, passed: 1 });
  });
});

describe('computeStreak', () => {
  const days = (...k: string[]) => new Set(k);
  it('counts consecutive days ending today', () => {
    expect(computeStreak(days('2026-03-08', '2026-03-09', '2026-03-10'), '2026-03-10')).toEqual({ current: 3, longest: 3 });
  });
  it('is not broken until the day is over: no activity today yet keeps yesterday\'s streak', () => {
    expect(computeStreak(days('2026-03-08', '2026-03-09'), '2026-03-10').current).toBe(2);
  });
  it('is broken after a missed day', () => {
    expect(computeStreak(days('2026-03-07', '2026-03-08'), '2026-03-10').current).toBe(0);
  });
  it('longest streak looks at the whole history', () => {
    const s = computeStreak(days('2026-02-01', '2026-02-02', '2026-02-03', '2026-02-04', '2026-03-10'), '2026-03-10');
    expect(s).toEqual({ current: 1, longest: 4 });
  });
  it('empty history', () => expect(computeStreak(new Set(), '2026-03-10')).toEqual({ current: 0, longest: 0 }));
  it('a late-night session and a morning session around 04:00 make one day, not two', () => {
    const a: Activity = new Map();
    addToActivity(a, { ts: at(2026, 3, 10, 22), ms: 1, rating: 3 }, 4);
    addToActivity(a, { ts: at(2026, 3, 11, 2), ms: 1, rating: 3 }, 4); // still the 10th
    expect([...a.keys()]).toEqual(['2026-03-10']);
    expect(computeStreak(new Set(a.keys()), '2026-03-10').current).toBe(1);
  });
});

describe('heatLevel / dayMinutes', () => {
  it('maps to 0..4 relative to the busiest day', () => {
    expect(heatLevel(0, 100)).toBe(0);
    expect(heatLevel(1, 100)).toBe(1);
    expect(heatLevel(50, 100)).toBe(2);
    expect(heatLevel(100, 100)).toBe(4);
    expect(heatLevel(5, 0)).toBe(0);
  });
  it('adds review time and logged minutes; any review time shows as at least a minute', () => {
    expect(dayMinutes(0, 0)).toBe(0);
    expect(dayMinutes(20_000, 0)).toBe(1);
    expect(dayMinutes(120_000, 15)).toBe(17);
  });
});

describe('rankWeak', () => {
  const w = (vocabId: string, lapses: number, retrievability: number) => ({ vocabId, lapses, retrievability });
  it('most lapses first, then lowest retention', () => {
    const r = rankWeak([w('a', 1, 0.9), w('b', 3, 0.95), w('c', 1, 0.6)]);
    expect(r.map((x) => x.vocabId)).toEqual(['b', 'c', 'a']);
  });
  it('includes low-retention words with no lapses, excludes solid ones', () => {
    const r = rankWeak([w('solid', 0, 0.95), w('fading', 0, 0.5)]);
    expect(r.map((x) => x.vocabId)).toEqual(['fading']);
  });
  it('respects the limit', () => {
    expect(rankWeak([w('a', 5, 1), w('b', 4, 1), w('c', 3, 1)], { limit: 2 }).map((x) => x.vocabId)).toEqual(['a', 'b']);
  });
});
