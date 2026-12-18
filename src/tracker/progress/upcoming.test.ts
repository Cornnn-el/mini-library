import { describe, expect, it } from 'vitest';
import type { CardLite } from './distribution';
import { upcoming } from './upcoming';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const card = (due: number, o: Partial<CardLite> = {}): CardLite => ({ vocabId: 'v', islandId: 'de', state: 'review', due, suspended: false, ...o });
const TODAY = '2026-03-12';

describe('upcoming reviews', () => {
  const cards = [
    card(at(2026, 3, 11, 10)),             // yesterday: overdue
    card(at(2026, 3, 12, 3)),              // 03:00 is before the 04:00 rollover: still study day 03-11, overdue
    card(at(2026, 3, 12, 9)),              // today
    card(at(2026, 3, 13, 2)),              // 02:00 belongs to study day 03-12: today
    card(at(2026, 3, 12, 9), { state: 'learning' }),
    card(at(2026, 3, 13, 5)),              // tomorrow
    card(at(2026, 3, 13, 22)),             // tomorrow
    card(at(2026, 3, 25, 12)),             // 13 days ahead: the last bar
    card(at(2026, 3, 26, 12)),             // beyond the 14 days
    card(at(2026, 3, 14, 12), { state: 'new' }),        // new cards are not "due"
    card(at(2026, 3, 14, 12), { suspended: true }),     // suspended cards never come up
  ];
  const u = upcoming(cards, TODAY, 4);
  it('overdue is its own bucket', () => { expect(u.overdue).toBe(2); });
  it('14 daily buckets starting today', () => {
    expect(u.days).toHaveLength(14);
    expect(u.days[0]).toEqual({ key: TODAY, count: 3 });
    expect(u.days[1]).toEqual({ key: '2026-03-13', count: 2 });
    expect(u.days[13]).toEqual({ key: '2026-03-25', count: 1 });
  });
  it('due tomorrow and the total', () => { expect(u.tomorrow).toBe(2); expect(u.total).toBe(2 + 3 + 2 + 1); });
  it('no cards: zeros and still 14 buckets', () => {
    const e = upcoming([], TODAY, 4);
    expect(e.overdue).toBe(0); expect(e.days).toHaveLength(14); expect(e.total).toBe(0);
  });
});
