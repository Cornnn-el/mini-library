import { useId, useMemo, useState } from 'react';
import type { StudyLogRow } from '../../db/db';
import { ChartTip } from './ChartTip';
import { fmtDay, monthOf } from './format';
import { addDays, dayMinutes, heatLevel, type Activity } from './stats';
import { WEEK_START, weekStartKey } from './weeks';
import { useWidth } from './useWidth';

/** 53 week columns always cover the last 12 months; the cells shrink to fit the width (4 px at the narrowest), they never scroll. */
const WEEKS = 53, LEFT = 30, TOP = 18, MIN_PITCH = 6, MAX_PITCH = 17;

/** Calendar of study minutes per day (review time plus the manual log). One hue, five shades. */
export function Heatmap({ activity, log, today }: { activity: Activity; log: StudyLogRow[]; today: string }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const [table, setTable] = useState(false);
  const id = useId();

  const logged = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of log) m.set(r.date, (m.get(r.date) ?? 0) + (r.minutes ?? 0));
    return m;
  }, [log]);
  const minutesOf = (k: string) => dayMinutes(activity.get(k)?.ms ?? 0, logged.get(k) ?? 0);
  const active = (k: string) => (activity.get(k)?.reviews ?? 0) > 0 || log.some((r) => r.date === k);

  const weeks = WEEKS;
  const pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, Math.floor((width - LEFT) / WEEKS))), GAP = pitch >= 12 ? 3 : 2, CELL = pitch - GAP;
  const start = addDays(weekStartKey(today, WEEK_START), -(WEEKS - 1) * 7); // a Monday, 52 weeks before this week
  const cells = useMemo(() => {
    const out: { key: string; w: number; d: number; min: number }[] = [];
    for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
      const key = addDays(start, w * 7 + d);
      if (key <= today) out.push({ key, w, d, min: minutesOf(key) });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weeks, start, today, activity, logged]);
  const max = Math.max(0, ...cells.map((c) => c.min));
  const days = cells.filter((c) => active(c.key)).length;
  const summary = `Study minutes per day, last 12 months. ${days} active days. Busiest day ${max} minutes.`;
  const text = (c: { key: string; min: number }) => `${fmtDay(c.key)}: ${c.min ? `${c.min} min` : 'no study'}${(activity.get(c.key)?.reviews ?? 0) ? `, ${activity.get(c.key)!.reviews} reviews` : ''}`;

  return (
    <figure className="chart" ref={box}>
      <figcaption className="chart-head">
        <h3>Study calendar</h3>
        <button type="button" className="btn small" aria-pressed={table} onClick={() => setTable((t) => !t)}>{table ? 'Show chart' : 'Show as table'}</button>
      </figcaption>
      {!table && width > 0 && (
        <>
          <svg width={LEFT + weeks * pitch} height={TOP + 7 * pitch} role="img" aria-labelledby={`${id}t ${id}d`} onPointerLeave={() => setTip(null)}>
            <title id={`${id}t`}>Study calendar</title><desc id={`${id}d`}>{summary}</desc>
            {(pitch >= 10 ? [['Mon', 0], ['Wed', 2], ['Fri', 4]] : [['Mon', 0], ['Fri', 4]] as const).map(([n, r]) => <text key={n} className="axis" x={LEFT - 6} y={TOP + (r as number) * pitch + CELL - 1} textAnchor="end">{n}</text>)}
            {/* a month label where the month changes, but never closer than 30 px to the previous one */}
            {Array.from({ length: weeks }, (_, w) => w).filter((w) => w === 0 || monthOf(addDays(start, w * 7)) !== monthOf(addDays(start, w * 7 - 7))).reduce<number[]>((out, w) => (out.length && (w - out[out.length - 1]) * pitch < 30 ? out : [...out, w]), [])
              .map((w) => <text key={w} className="axis" x={LEFT + w * pitch} y={11}>{monthOf(addDays(start, w * 7))}</text>)}
            {cells.map((c) => (
              <rect key={c.key} className={`cell lv${heatLevel(c.min, max)}` + (c.key === today ? ' today' : '')} rx={CELL > 8 ? 3 : 1}
                x={LEFT + c.w * pitch} y={TOP + c.d * pitch} width={CELL} height={CELL}
                onPointerMove={() => setTip({ x: Math.min(Math.max(0, width - 170), Math.max(0, LEFT + c.w * pitch - 50)), y: TOP + c.d * pitch + CELL + 8, text: text(c) })} />
            ))}
          </svg>
          <ChartTip tip={tip} />
          <p className="legend" aria-hidden="true">Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`sw lv${l}`} />)} More</p>
        </>
      )}
      {table && (
        <div className="tbl-wrap"><table className="pg-table">
          <caption className="sr-only">{summary}</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">Minutes</th><th scope="col">Reviews</th></tr></thead>
          <tbody>{[...cells].reverse().filter((c) => active(c.key)).map((c) => <tr key={c.key}><th scope="row">{c.key}</th><td>{c.min}</td><td>{activity.get(c.key)?.reviews ?? 0}</td></tr>)}</tbody>
        </table></div>
      )}
    </figure>
  );
}
