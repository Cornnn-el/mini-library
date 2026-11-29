// The "study day" starts at the rollover hour (default 04:00), so late-night study counts for the day it started.
function parts(now: number, rollover: number) {
  const shifted = new Date(now - rollover * 3_600_000);
  return { y: shifted.getFullYear(), m: shifted.getMonth(), d: shifted.getDate() };
}

export function studyDayStart(now: number, rollover: number): number {
  const { y, m, d } = parts(now, rollover);
  return new Date(y, m, d, rollover).getTime();
}

export function studyDayEnd(now: number, rollover: number): number {
  const { y, m, d } = parts(now, rollover);
  return new Date(y, m, d + 1, rollover).getTime();
}

/** 'YYYY-MM-DD' of the study day that contains `now`. */
export function studyDayKey(now: number, rollover: number): string {
  const { y, m, d } = parts(now, rollover);
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
