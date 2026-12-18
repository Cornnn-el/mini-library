import { studyDayKey } from '../review/studyDay';
import type { CardLite } from './distribution';
import { addDays } from './stats';

/** Cards due per study day: an overdue bucket (before today), then today and the 13 days after it. New and suspended cards are not due. */
export function upcoming(cards: CardLite[], today: string, rollover: number, n = 14) {
  const days = Array.from({ length: n }, (_, i) => ({ key: addDays(today, i), count: 0 }));
  const index = new Map(days.map((d, i) => [d.key, i]));
  let overdue = 0;
  for (const c of cards) {
    if (c.suspended || c.state === 'new') continue;
    const k = studyDayKey(c.due, rollover);
    if (k < today) overdue++;
    else { const i = index.get(k); if (i !== undefined) days[i].count++; }
  }
  return { overdue, days, tomorrow: days[1]?.count ?? 0, total: overdue + days.reduce((s, d) => s + d.count, 0) };
}
