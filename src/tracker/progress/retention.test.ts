import { describe, expect, it } from 'vitest';
import { MIN_ANSWERS, retentionRecent, retentionWeeks, type RetentionRow } from './retention';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const TODAY = '2026-03-12';
const rows = (n: number, ts: number, o: Partial<RetentionRow> = {}, rating: RetentionRow['rating'] = 3): RetentionRow[] =>
  Array.from({ length: n }, () => ({ ts, mode: 'scheduled', prevState: 'review', rating, ...o }));

describe('retentionWeeks', () => {
  const data = [
    ...rows(20, at(2026, 3, 3)), ...rows(5, at(2026, 3, 4), {}, 1),   // week 03-02: 25 answers, 20 kept
    ...rows(1, at(2026, 3, 9, 2), {}, 1),                              // 02:00 on Monday = still Sunday 03-08: week 03-02 as well
    ...rows(19, at(2026, 3, 10)),                                      // week 03-09: only 19 answers
    ...rows(30, at(2026, 2, 24), { mode: 'free' }),                    // free practice never counts
    ...rows(30, at(2026, 2, 25), { prevState: 'learning' }),           // not a Review-state card at answer time
    ...rows(30, at(2026, 2, 26), { prevState: 'new' }), ...rows(30, at(2026, 2, 26), { prevState: undefined }),
    ...rows(20, at(2026, 2, 17), {}, 2),                               // Hard counts as remembered
  ];
  const w = retentionWeeks(data, TODAY, 4);
  it('12 weeks, oldest first, the last is the current week', () => { expect(w).toHaveLength(12); expect(w.at(-1)!.week).toBe('2026-03-09'); });
  it('rate = Hard, Good or Easy over scheduled Review-state answers, rollover respected', () => {
    expect(w.at(-2)).toEqual({ week: '2026-03-02', n: 26, kept: 20, rate: 20 / 26 });
  });
  it('a week under 20 answers is a gap (null) but keeps its count', () => {
    expect(MIN_ANSWERS).toBe(20);
    expect(w.at(-1)).toEqual({ week: '2026-03-09', n: 19, kept: 19, rate: null });
  });
  it('exactly 20 answers is enough, Hard counts as kept', () => {
    expect(w.find((x) => x.week === '2026-02-16')).toEqual({ week: '2026-02-16', n: 20, kept: 20, rate: 1 });
  });
  it('free, learning and new answers are excluded, so their week stays empty', () => {
    expect(w.find((x) => x.week === '2026-02-23')).toEqual({ week: '2026-02-23', n: 0, kept: 0, rate: null });
  });
  it('no data: twelve gaps, no NaN', () => { expect(retentionWeeks([], TODAY, 4).every((x) => x.rate === null && x.n === 0)).toBe(true); });
});

describe('retentionRecent (last 30 study days)', () => {
  it('counts only the last 30 days, with no minimum', () => {
    const r = retentionRecent([...rows(3, at(2026, 3, 1)), ...rows(1, at(2026, 3, 2), {}, 1), ...rows(5, at(2026, 1, 5))], TODAY, 4);
    expect(r).toEqual({ n: 4, kept: 3, rate: 0.75 });
  });
  it('is null without answers', () => { expect(retentionRecent([], TODAY, 4)).toEqual({ n: 0, kept: 0, rate: null }); });
});
