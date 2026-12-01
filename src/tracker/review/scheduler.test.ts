import { describe, expect, it } from 'vitest';
import type { CardRow } from '../../db/db';
import { applyRating, formatInterval, makeScheduler, previewIntervals } from './scheduler';

const NOW = new Date('2026-03-10T10:00:00Z');
const sched = makeScheduler(0.9, false); // no fuzz: deterministic
const fresh = (): CardRow => ({ id: 'c', islandId: 'i', vocabId: 'v', key: 'recognition', kind: 'recognition', state: 'new', due: NOW.getTime(), suspended: false, createdAt: 1 });

describe('applyRating', () => {
  it('new card + Good enters learning, due in minutes', () => {
    const c = applyRating(fresh(), 3, NOW, sched);
    expect(c.state).toBe('learning');
    expect(c.due - NOW.getTime()).toBeGreaterThan(0);
    expect(c.due - NOW.getTime()).toBeLessThan(3_600_000);
    expect(c.reps).toBe(1);
    expect(c.stability).toBeGreaterThan(0);
  });
  it('new card + Easy graduates straight to review, due in days', () => {
    const c = applyRating(fresh(), 4, NOW, sched);
    expect(c.state).toBe('review');
    expect(c.due - NOW.getTime()).toBeGreaterThan(86_400_000);
  });
  it('keeps identity fields and does not mutate the input', () => {
    const before = fresh();
    const c = applyRating(before, 1, NOW, sched);
    expect(c).toMatchObject({ id: 'c', vocabId: 'v', key: 'recognition', kind: 'recognition', suspended: false });
    expect(before.state).toBe('new');
    expect(before.reps).toBeUndefined();
  });
  it('a lapse on a review card goes to relearning and counts a lapse', () => {
    const rev = applyRating(fresh(), 4, NOW, sched);
    const later = new Date(rev.due);
    const lapsed = applyRating(rev, 1, later, sched);
    expect(lapsed.state).toBe('relearning');
    expect(lapsed.lapses).toBe(1);
  });
  it('a stored card can be rated again (fields survive the round trip)', () => {
    const rev = applyRating(fresh(), 4, NOW, sched);
    const good = applyRating(rev, 3, new Date(rev.due), sched);
    expect(good.state).toBe('review');
    expect(good.stability!).toBeGreaterThan(rev.stability!);
    expect(good.due).toBeGreaterThan(rev.due);
  });
});

describe('previewIntervals', () => {
  it('labels all four buttons and later grades are never shorter', () => {
    const p = previewIntervals(fresh(), NOW, sched);
    expect(Object.keys(p.labels)).toEqual(['1', '2', '3', '4']);
    expect(p.ms[1]).toBeLessThanOrEqual(p.ms[2]);
    expect(p.ms[2]).toBeLessThanOrEqual(p.ms[3]);
    expect(p.ms[3]).toBeLessThanOrEqual(p.ms[4]);
  });
});

describe('formatInterval', () => {
  it.each([
    [30_000, '<1m'], [60_000, '1m'], [600_000, '10m'], [5_400_000, '2h'], [86_400_000, '1d'],
    [8 * 86_400_000, '8d'], [45 * 86_400_000, '1.5mo'], [400 * 86_400_000, '1.1y'],
  ])('%i ms -> %s', (ms, label) => expect(formatInterval(ms)).toBe(label));
});
