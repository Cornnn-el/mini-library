import { addDays, weekdayMon0 } from './stats';

/** First day of the week as a weekday index: 0 = Monday ... 6 = Sunday. Change this one constant to start weeks on another day. */
export const WEEK_START = 0;

/** The day key of the first day of the week that contains `key`. Day keys step in whole calendar days, so daylight saving cannot shift a bucket. */
export const weekStartKey = (key: string, start = WEEK_START) => addDays(key, -((weekdayMon0(key) - start + 7) % 7));

/** The week start keys of the last n weeks, ending with the week that contains `todayKey`, oldest first. */
export const lastNWeekStarts = (todayKey: string, n: number, start = WEEK_START) => {
  const last = weekStartKey(todayKey, start);
  return Array.from({ length: n }, (_, i) => addDays(last, (i - n + 1) * 7));
};
