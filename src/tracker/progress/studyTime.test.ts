import { describe, expect, it } from 'vitest';
import { studyTime } from './studyTime';

describe('studyTime', () => {
  const t = studyTime(5_400_000, [
    { minutes: 30, category: 'grammar' }, { minutes: 15, category: 'grammar' }, { minutes: 45, category: 'listening' },
    { minutes: 10 }, { category: 'reading' }, // no category counts as other; a note without minutes adds nothing
  ]);
  it('review time plus logged minutes', () => { expect(t.reviewMin).toBe(90); expect(t.loggedMin).toBe(100); expect(t.totalMin).toBe(190); });
  it('hours rounded to one decimal', () => { expect(t.hours).toBe(3.2); });
  it('breakdown by log category in the standard order, empty ones left out', () => {
    expect(t.byCategory.map((c) => [c.id, c.minutes])).toEqual([['grammar', 45], ['listening', 45], ['other', 10]]);
  });
  it('nothing recorded: zeros', () => {
    const e = studyTime(0, []);
    expect(e).toMatchObject({ reviewMin: 0, loggedMin: 0, totalMin: 0, hours: 0, byCategory: [] });
  });
  it('a few seconds of review still show as under a minute, not as NaN', () => { expect(studyTime(20_000, []).reviewMin).toBe(0); });
});
