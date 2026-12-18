import type { Insights } from './insights';
import type { GrowthRange } from './growth';
import { ChartFrame, localX } from './ChartFrame';
import { fmtDay, fmtMonthYear, niceCeil } from './format';

const H = 190, M = { l: 42, r: 12, t: 14, b: 26 };
const RANGES: { id: GrowthRange; label: string }[] = [{ id: '3m', label: '3 months' }, { id: '12m', label: '12 months' }, { id: 'all', label: 'All' }];

/** Cumulative words over time (area plus line), with a range switch and the total / this week / this month tiles above it. */
export function GrowthChart({ ins, range, onRange }: { ins: Insights; range: GrowthRange; onRange: (r: GrowthRange) => void }) {
  const { tiles, growth: { points: pts } } = ins, n = pts.length;
  const label = (i: number) => `${fmtDay(pts[i].key)}: ${pts[i].total} word${pts[i].total === 1 ? '' : 's'}`;
  const gained = pts[n - 1].total - pts[0].total;
  const summary = `Words over time, ${RANGES.find((r) => r.id === range)!.label.toLowerCase()}. ${tiles.total} words now, ${gained} added in this range.`;
  const long = n > 120, rows = (long ? pts.filter((_, i) => (n - 1 - i) % 7 === 0) : pts).slice().reverse();
  const lead = (
    <>
      <ul className="pg-tiles small">
        <li className="tile"><b>{tiles.total}</b><span>words</span></li>
        <li className="tile"><b>{tiles.week}</b><span>added this week</span></li>
        <li className="tile"><b>{tiles.month}</b><span>added this month</span></li>
      </ul>
      <div className="pg-range" role="group" aria-label="Growth range">
        {RANGES.map((r) => <button key={r.id} type="button" className={'btn small' + (range === r.id ? ' primary' : '')} aria-pressed={range === r.id} onClick={() => onRange(r.id)}>{r.label}</button>)}
      </div>
    </>
  );
  return (
    <ChartFrame title="Vocabulary growth" summary={summary} empty={tiles.total === 0 ? 'Add words to see growth.' : undefined} lead={lead}
      note={long ? 'The table lists one row per week.' : undefined}
      table={{ head: ['Day', 'Words'], rows: rows.map((p) => [p.key, p.total]) }}>
      {(width, show, hide, id) => {
        const max = niceCeil(Math.max(...pts.map((p) => p.total))), pw = Math.max(0, width - M.l - M.r), ph = H - M.t - M.b;
        const x = (i: number) => M.l + (n === 1 ? pw / 2 : (i / (n - 1)) * pw), y = (v: number) => M.t + ph - (v / max) * ph;
        const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.total).toFixed(1)}`).join('');
        const step = Math.ceil(n / 24), marks = [...new Set([...Array.from({ length: Math.ceil(n / step) }, (_, k) => k * step), n - 1])];
        const ticks = n === 1 ? [0] : [0, 1, 2, 3].map((k) => Math.round((k * (n - 1)) / 3));
        const tickText = (i: number) => (n > 100 ? fmtMonthYear(pts[i].key) : fmtDay(pts[i].key));
        return (
          <svg width={width} height={H} role="img" aria-labelledby={`${id}t ${id}d`}>
            <title id={`${id}t`}>Vocabulary growth</title><desc id={`${id}d`}>{summary}</desc>
            {[0, max / 2, max].map((v) => (
              <g key={v}><line className="grid" x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} /><text className="axis" x={M.l - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>
            ))}
            {n > 1 && <path className="area" d={`${line}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} />}
            {n > 1 && <path className="line" d={line} />}
            {ticks.map((i, k) => <text key={i} className="axis" x={x(i)} y={H - 6} textAnchor={n === 1 ? 'middle' : k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle'}>{tickText(i)}</text>)}
            <rect className="hit wide" x={M.l} y={M.t} width={pw} height={ph} onPointerLeave={hide}
              onPointerMove={(e) => { const i = n === 1 ? 0 : Math.min(n - 1, Math.max(0, Math.round(((localX(e) - M.l) / pw) * (n - 1)))); show(x(i) - 60, y(pts[i].total) - 34, label(i)); }} />
            {marks.map((i) => (
              <circle key={i} className="pt" cx={x(i)} cy={y(pts[i].total)} r={4} tabIndex={0} role="img" aria-label={label(i)}
                onFocus={() => show(x(i) - 60, y(pts[i].total) - 34, label(i))} onBlur={hide} />
            ))}
          </svg>
        );
      }}
    </ChartFrame>
  );
}
