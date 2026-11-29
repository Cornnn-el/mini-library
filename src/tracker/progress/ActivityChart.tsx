import { useId, useMemo, useState } from 'react';
import { ChartTip } from './ChartTip';
import { fmtDay, niceCeil } from './format';
import { lastNDays, type Activity } from './stats';
import { useWidth } from './useWidth';

const H = 190, M = { l: 38, r: 10, t: 14, b: 24 };

/** Reviews per day. One hue, thin rounded columns, a hairline goal line, a table for keyboard and screen-reader users. */
export function ActivityChart({ activity, today, goal }: { activity: Activity; today: string; goal: number }) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const [table, setTable] = useState(false);
  const id = useId();

  const days = width && width < 520 ? 14 : 30;
  const keys = useMemo(() => lastNDays(today, days), [today, days]);
  const data = keys.map((k) => ({ key: k, reviews: activity.get(k)?.reviews ?? 0, passed: activity.get(k)?.passed ?? 0 }));
  const total = data.reduce((s, d) => s + d.reviews, 0);
  const best = data.reduce((b, d) => (d.reviews > b.reviews ? d : b), data[0]);
  const max = niceCeil(Math.max(best.reviews, goal));

  const pw = Math.max(0, width - M.l - M.r), ph = H - M.t - M.b;
  const slot = pw / days, bw = Math.min(24, Math.max(3, slot - 3));
  const y = (v: number) => M.t + ph - (v / max) * ph;
  const label = (d: typeof data[number]) => `${fmtDay(d.key)}: ${d.reviews} review${d.reviews === 1 ? '' : 's'}${d.reviews ? `, ${Math.round((d.passed / d.reviews) * 100)}% passed` : ''}`;
  const summary = `Reviews per day, last ${days} days. Total ${total}. ${best.reviews ? `Busiest day ${fmtDay(best.key)} with ${best.reviews}.` : 'No reviews yet.'} Daily goal ${goal}.`;

  /** Column with a 4px rounded top and a square base. */
  const bar = (x: number, h: number) => {
    const r = Math.min(4, h / 2, bw / 2), b = M.t + ph;
    return `M${x},${b} V${b - h + r} Q${x},${b - h} ${x + r},${b - h} H${x + bw - r} Q${x + bw},${b - h} ${x + bw},${b - h + r} V${b} Z`;
  };

  return (
    <figure className="chart" ref={box}>
      <figcaption className="chart-head">
        <h3>Reviews per day</h3>
        <button type="button" className="btn small" aria-pressed={table} onClick={() => setTable((t) => !t)}>{table ? 'Show chart' : 'Show as table'}</button>
      </figcaption>
      {!table && width > 0 && (
        <>
          <svg width={width} height={H} role="img" aria-labelledby={`${id}t ${id}d`} onPointerLeave={() => setTip(null)}>
            <title id={`${id}t`}>Reviews per day</title><desc id={`${id}d`}>{summary}</desc>
            {[0, max / 2, max].map((v) => (
              <g key={v}>
                <line className="grid" x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} />
                <text className="axis" x={M.l - 6} y={y(v) + 4} textAnchor="end">{v}</text>
              </g>
            ))}
            {data.map((d, i) => {
              const x = M.l + i * slot + (slot - bw) / 2;
              return (
                <g key={d.key}>
                  {d.reviews > 0 && <path className="bar" d={bar(x, Math.max(2, (d.reviews / max) * ph))} />}
                  {(days - 1 - i) % (days === 14 ? 4 : 7) === 0 && (
                    <text className="axis" x={x + bw / 2} y={H - 6} textAnchor="middle">{i === days - 1 ? 'Today' : fmtDay(d.key)}</text>
                  )}
                  <rect className="hit" x={M.l + i * slot} y={M.t} width={slot} height={ph}
                    onPointerMove={() => setTip({ x: Math.min(width - 160, Math.max(0, x - 60)), y: Math.max(0, y(d.reviews) - 34), text: label(d) })} />
                </g>
              );
            })}
            <line className="goal" x1={M.l} x2={width - M.r} y1={y(goal)} y2={y(goal)} />
            <text className="axis goal-t" x={width - M.r} y={y(goal) - 4} textAnchor="end">goal {goal}</text>
          </svg>
          <ChartTip tip={tip} />
        </>
      )}
      {table && (
        <div className="tbl-wrap"><table className="pg-table">
          <caption className="sr-only">{summary}</caption>
          <thead><tr><th scope="col">Day</th><th scope="col">Reviews</th><th scope="col">Passed</th></tr></thead>
          <tbody>{[...data].reverse().map((d) => <tr key={d.key}><th scope="row">{fmtDay(d.key)}</th><td>{d.reviews}</td><td>{d.passed}</td></tr>)}</tbody>
        </table></div>
      )}
    </figure>
  );
}
