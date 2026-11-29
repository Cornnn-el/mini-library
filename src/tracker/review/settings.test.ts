import { describe, expect, it } from 'vitest';
import { SETTINGS_DEFAULTS } from '../../config';
import { normalizeSettings } from './settings';

describe('normalizeSettings', () => {
  it('fills defaults for a missing row', () => {
    expect(normalizeSettings(undefined)).toEqual({ id: 'main', ...SETTINGS_DEFAULTS });
  });
  it('keeps valid values', () => {
    expect(normalizeSettings({ newPerDay: 5, desiredRetention: 0.85, rolloverHour: 3, lenientUmlaut: false })).toMatchObject({ newPerDay: 5, desiredRetention: 0.85, rolloverHour: 3, lenientUmlaut: false });
  });
  it('clamps and rounds out-of-range or odd values', () => {
    const s = normalizeSettings({ newPerDay: -3, maxReviewsPerDay: 1e9, desiredRetention: 2, rolloverHour: 30, dailyGoal: 0 });
    expect(s.newPerDay).toBe(0);
    expect(s.maxReviewsPerDay).toBe(9999);
    expect(s.desiredRetention).toBe(0.99);
    expect(s.rolloverHour).toBe(23);
    expect(s.dailyGoal).toBe(1);
    expect(normalizeSettings({ newPerDay: 7.6 }).newPerDay).toBe(8);
    expect(normalizeSettings({ desiredRetention: Number.NaN }).desiredRetention).toBe(SETTINGS_DEFAULTS.desiredRetention);
  });
  it('keeps lastBackupAt (set by the backup feature) and ignores junk', () => {
    expect(normalizeSettings({ lastBackupAt: 123 }).lastBackupAt).toBe(123);
    expect(normalizeSettings({ lastBackupAt: Number.NaN }).lastBackupAt).toBeUndefined();
  });
});
