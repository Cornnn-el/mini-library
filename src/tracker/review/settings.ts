import { SETTINGS_DEFAULTS } from '../../config';
import type { SettingsRow } from '../../db/db';

const clamp = (v: unknown, min: number, max: number, fallback: number, int = true) => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const c = Math.min(max, Math.max(min, n));
  return int ? Math.round(c) : c;
};

/** Fill in defaults and force every value into a sane range. */
export function normalizeSettings(raw?: Partial<SettingsRow>): SettingsRow {
  const d = SETTINGS_DEFAULTS;
  const last = raw?.lastBackupAt;
  const active = raw?.activeIslandId;
  return {
    id: 'main',
    newPerDay: clamp(raw?.newPerDay, 0, 500, d.newPerDay),
    maxReviewsPerDay: clamp(raw?.maxReviewsPerDay, 0, 9999, d.maxReviewsPerDay),
    desiredRetention: clamp(raw?.desiredRetention, 0.7, 0.99, d.desiredRetention, false),
    lenientUmlaut: typeof raw?.lenientUmlaut === 'boolean' ? raw.lenientUmlaut : d.lenientUmlaut,
    rolloverHour: clamp(raw?.rolloverHour, 0, 23, d.rolloverHour),
    autoplayAudio: typeof raw?.autoplayAudio === 'boolean' ? raw.autoplayAudio : d.autoplayAudio,
    dailyGoal: clamp(raw?.dailyGoal, 1, 1000, d.dailyGoal),
    ...(typeof last === 'number' && Number.isFinite(last) ? { lastBackupAt: last } : {}),
    ...(typeof active === 'string' && active ? { activeIslandId: active } : {}),
  };
}
