import { useId, useMemo, useState } from 'react';
import type { StudyLogRow } from '../../db/db';
import { ChartTip } from './ChartTip';
import { fmtDay, monthOf } from './format';
import { addDays, dayMinutes, heatLevel, weekdayMon0, type Activity } from './stats';
import { useWidth } from './useWidth';

const CELL = 14, GAP = 3, LEFT = 30, TOP = 18;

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

  const weeks = Math.max(8, Math.min(26, Math.floor((width - LEFT) / (CELL + GAP))));
  const start = addDays(today, -weekdayMon0(today) - (weeks - 1) * 7); // a Monday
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
  const summary = `Study minutes per day, last ${weeks} weeks. ${days} active days. Busiest day ${max} minutes.`;
  const text = (c: { key: string; min: number }) => `${fmtDay(c.key)}: ${c.min ? `${c.min} min` : 'no study'}${(activity.get(c.key)?.reviews ?? 0) ? `, ${activity.get(c.key)!.reviews} reviews` : ''}`;

  return (
    <figure className="chart" ref={box}>
      <figcaption className="chart-head">
        <h3>Study calendar</h3>
        <button type="button" className="btn small" aria-pressed={table} onClick={() => setTable((t) => !t)}>{table ? 'Show chart' : 'Show as table'}</button>
      </figcaption>
      {!table && width > 0 && (
        <>
          <svg width={LEFT + weeks * (CELL + GAP)} height={TOP + 7 * (CELL + GAP)} role="img" aria-labelledby={`${id}t ${id}d`} onPointerLeave={() => setTip(null)}>
            <title id={`${id}t`}>Study calendar</title><desc id={`${id}d`}>{summary}</desc>
            {['Mon', 'Wed', 'Fri'].map((n, i) => <text key={n} className="axis" x={LEFT - 6} y={TOP + i * 2 * (CELL + GAP) + CELL - 2} textAnchor="end">{n}</text>)}
            {Array.from({ length: weeks }, (_, w) => w).filter((w, _i, all) => {
              // a month label where the month changes, but never closer than 3 weeks to the previous one
              const k = addDays(start, w * 7);
              const changed = w === 0 || monthOf(k) !== monthOf(addDays(k, -7));
              const prev = all.slice(0, w).reverse().find((x) => x === 0 || monthOf(addDays(start, x * 7)) !== monthOf(addDays(start, x * 7 - 7)));
              return changed && (prev === undefined || w - prev >= 3 || w === 0);
            }).map((w) => <text key={w} className="axis" x={LEFT + w * (CELL + GAP)} y={11}>{monthOf(addDays(start, w * 7))}</text>)}
            {cells.map((c) => (
              <rect key={c.key} className={`cell lv${heatLevel(c.min, max)}` + (c.key === today ? ' today' : '')} rx={3}
                x={LEFT + c.w * (CELL + GAP)} y={TOP + c.d * (CELL + GAP)} width={CELL} height={CELL}
                onPointerMove={() => setTip({ x: Math.min(Math.max(0, width - 170), Math.max(0, LEFT + c.w * (CELL + GAP) - 50)), y: TOP + c.d * (CELL + GAP) + CELL + 8, text: text(c) })} />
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
