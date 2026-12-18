import { describe, expect, it } from 'vitest';
import { lastNWeekStarts, weekStartKey } from './weeks';

describe('week buckets (Monday start by default)', () => {
  it('maps every weekday to the Monday on or before it', () => {
    expect(weekStartKey('2026-03-12')).toBe('2026-03-09'); // Thursday
    expect(weekStartKey('2026-03-09')).toBe('2026-03-09'); // Monday itself
    expect(weekStartKey('2026-03-15')).toBe('2026-03-09'); // Sunday belongs to the week that started on Monday
  });
  it('honours another week start', () => {
    expect(weekStartKey('2026-03-12', 6)).toBe('2026-03-08'); // weeks start on Sunday
  });
  it('lists the last n weeks oldest first', () => {
    expect(lastNWeekStarts('2026-03-12', 3)).toEqual(['2026-02-23', '2026-03-02', '2026-03-09']);
  });
  it('is not shifted by daylight saving: day keys step in whole calendar days', () => {
    expect(weekStartKey('2026-03-29')).toBe('2026-03-23'); // EU spring-forward Sunday
    expect(weekStartKey('2026-04-01')).toBe('2026-03-30');
    expect(lastNWeekStarts('2026-03-30', 3)).toEqual(['2026-03-16', '2026-03-23', '2026-03-30']);
    expect(weekStartKey('2026-03-08')).toBe('2026-03-02'); // US spring-forward Sunday
    expect(lastNWeekStarts('2026-11-02', 2)).toEqual(['2026-10-26', '2026-11-02']); // US fall-back week
  });
});
