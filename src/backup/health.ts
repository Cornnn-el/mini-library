const DAY = 86_400_000;

/**
 * Show the reminder when there is data and the last backup is older than `days`.
 * Never backed up: count from when the data started, so a brand-new note does not nag.
 */
export function reminderDue(now: number, lastBackupAt: number | undefined, dataSince: number | undefined, days: number): boolean {
  if (dataSince === undefined) return false;
  return now - (lastBackupAt ?? dataSince) > days * DAY;
}

const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

export function lastBackupLabel(now: number, last: number | undefined): string {
  if (last === undefined) return 'Never';
  const n = Math.max(0, Math.round((startOfDay(now) - startOfDay(last)) / DAY));
  return n === 0 ? 'Today' : n === 1 ? '1 day ago' : `${n} days ago`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${Math.round(n)} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(1).replace(/\.0$/, '')} ${u[i]}`;
}
