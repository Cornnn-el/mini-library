import { describe, expect, it } from 'vitest';
import { formatBytes, lastBackupLabel, reminderDue } from './health';

const DAY = 86_400_000;
describe('reminderDue', () => {
  const now = 100 * DAY;
  it('no data worth backing up: never', () => expect(reminderDue(now, undefined, undefined, 7)).toBe(false));
  it('recent backup: no reminder', () => expect(reminderDue(now, now - 3 * DAY, now - 50 * DAY, 7)).toBe(false));
  it('backup older than the limit: reminder', () => expect(reminderDue(now, now - 8 * DAY, now - 50 * DAY, 7)).toBe(true));
  it('exactly the limit: not yet', () => expect(reminderDue(now, now - 7 * DAY, now - 50 * DAY, 7)).toBe(false));
  it('never backed up: counts from when the data started, so a brand-new note does not nag', () => {
    expect(reminderDue(now, undefined, now - 2 * DAY, 7)).toBe(false);
    expect(reminderDue(now, undefined, now - 9 * DAY, 7)).toBe(true);
  });
});
describe('lastBackupLabel', () => {
  const now = new Date(2026, 2, 10, 15).getTime();
  it.each([
    [undefined, 'Never'], [new Date(2026, 2, 10, 1).getTime(), 'Today'], [new Date(2026, 2, 9, 23).getTime(), '1 day ago'],
    [new Date(2026, 2, 3, 12).getTime(), '7 days ago'],
  ])('%s -> %s', (last, label) => expect(lastBackupLabel(now, last)).toBe(label));
});
describe('formatBytes', () => {
  it.each([[0, '0 B'], [999, '999 B'], [1536, '1.5 KB'], [5 * 1024 * 1024, '5 MB'], [3.2 * 1024 ** 3, '3.2 GB']])('%d -> %s', (n, s) => expect(formatBytes(n)).toBe(s));
});
