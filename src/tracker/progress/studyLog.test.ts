import { describe, expect, it } from 'vitest';
import { validateLog } from './studyLog';

const TODAY = '2026-03-10';
describe('validateLog', () => {
  it('accepts minutes alone and trims text', () => {
    const r = validateLog({ date: '2026-03-09', minutes: '30', category: 'grammar', note: '  Dativ  ', resource: '' }, TODAY, 'id1', 'i');
    expect(r.errors).toEqual([]);
    expect(r.row).toEqual({ id: 'id1', islandId: 'i', date: '2026-03-09', minutes: 30, category: 'grammar', note: 'Dativ' });
  });
  it('accepts a note without minutes', () => {
    expect(validateLog({ date: TODAY, minutes: '', category: '', note: 'Watched a film', resource: 'Netflix' }, TODAY, 'x', 'i').row).toMatchObject({ note: 'Watched a film', resource: 'Netflix' });
  });
  it('needs minutes or a note', () => {
    expect(validateLog({ date: TODAY, minutes: '', category: '', note: '', resource: '' }, TODAY, 'x', 'i').errors).toEqual(['Enter minutes or a short note.']);
  });
  it('rejects bad minutes and future or invalid dates', () => {
    expect(validateLog({ date: TODAY, minutes: '0', category: '', note: 'x', resource: '' }, TODAY, 'x', 'i').errors).toContain('Minutes must be a whole number from 1 to 1440.');
    expect(validateLog({ date: TODAY, minutes: '2.5', category: '', note: '', resource: '' }, TODAY, 'x', 'i').errors).toContain('Minutes must be a whole number from 1 to 1440.');
    expect(validateLog({ date: '2026-03-11', minutes: '5', category: '', note: '', resource: '' }, TODAY, 'x', 'i').errors).toContain('The date cannot be in the future.');
    expect(validateLog({ date: '', minutes: '5', category: '', note: '', resource: '' }, TODAY, 'x', 'i').errors).toContain('Pick a date.');
  });
  it('ignores an unknown category', () => {
    expect(validateLog({ date: TODAY, minutes: '5', category: 'nonsense', note: '', resource: '' }, TODAY, 'x', 'i').row?.category).toBeUndefined();
  });
});
