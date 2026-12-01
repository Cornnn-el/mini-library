import type { StudyLogRow } from '../../db/db';

export const LOG_CATEGORIES: { id: NonNullable<StudyLogRow['category']>; label: string }[] = [
  { id: 'grammar', label: 'Grammar' }, { id: 'listening', label: 'Listening' }, { id: 'speaking', label: 'Speaking' },
  { id: 'reading', label: 'Reading' }, { id: 'writing', label: 'Writing' }, { id: 'vocab', label: 'Vocabulary' }, { id: 'other', label: 'Other' },
];

export interface LogForm { date: string; minutes: string; category: string; note: string; resource: string }

/** Check the manual study-log form. `today` is the current study day, so "today" matches the Review tab. */
export function validateLog(f: LogForm, today: string, id: string, islandId: string): { row?: StudyLogRow; errors: string[] } {
  const errors: string[] = [];
  const note = f.note.trim(), resource = f.resource.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) errors.push('Pick a date.');
  else if (f.date > today) errors.push('The date cannot be in the future.');
  let minutes: number | undefined;
  if (f.minutes.trim() !== '') {
    const n = Number(f.minutes);
    if (!Number.isInteger(n) || n < 1 || n > 1440) errors.push('Minutes must be a whole number from 1 to 1440.');
    else minutes = n;
  } else if (!note) errors.push('Enter minutes or a short note.');
  if (errors.length) return { errors };
  const row: StudyLogRow = { id, islandId, date: f.date };
  if (minutes) row.minutes = minutes;
  const cat = LOG_CATEGORIES.find((c) => c.id === f.category);
  if (cat) row.category = cat.id;
  if (note) row.note = note;
  if (resource) row.resource = resource;
  return { row, errors };
}
