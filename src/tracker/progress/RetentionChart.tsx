import { ChartFrame } from './ChartFrame';
import { fmtDay, pct } from './format';
import type { Insights } from './insights';
import { MIN_ANSWERS } from './retention';

const H = 190, M = { l: 40, r: 12, t: 14, b: 26 };

/** Weekly true retention, with the desired retention as a dashed line. Weeks under the minimum number of answers are gaps in the line. */
export function RetentionChart({ ins, desired }: { ins: Insights; desired: number }) {
  const { retention: weeks, retention30: r30 } = ins;
  const gaps = weeks.filter((w) => w.rate === null && w.n > 0).length, blank = weeks.filter((w) => w.n === 0).length;
  const label = (i: number) => { const w = weeks[i]; return `Week of ${fmtDay(w.week)}: ${w.rate === null ? `not enough answers (${w.n} of ${MIN_ANSWERS} needed)` : `${pct(w.rate)} remembered, ${w.kept} of ${w.n} answers`}`; };
  const summary = `Weekly retention, last 12 weeks. ${r30.rate === null ? 'No scheduled review answers in the last 30 days.' : `Last 30 days: ${pct(r30.rate)} from ${r30.n} answers.`} Desired retention ${pct(desired)}. ${gaps + blank} week${gaps + blank === 1 ? '' : 's'} left blank for too few answers.`;
  const lead = (
    <ul className="pg-tiles small">
      <li className="tile"><b>{r30.rate === null ? '–' : pct(r30.rate)}</b><span>retention, last 30 days</span><small>{r30.n ? `${r30.n} answers` : 'no answers yet'}</small></li>
    </ul>
  );
  return (
    <ChartFrame title="Retention" summary={summary} lead={lead} empty={r30.n === 0 && weeks.every((w) => w.n === 0) ? 'Review some cards to see retention.' : undefined}
      note={`Counts scheduled answers on cards that were in the Review state (not new or learning); Hard, Good and Easy count as remembered. Free practice is not included. A week with fewer than ${MIN_ANSWERS} such answers is left blank.`}
      table={{ head: ['Week starting', 'Answers', 'Remembered', 'Retention'], rows: [...weeks].reverse().map((w) => [w.week, w.n, w.kept, w.rate === null ? 'not enough answers' : pct(w.rate)]) }}>
      {(width, show, hide, id) => {
        const pw = Math.max(0, width - M.l - M.r), ph = H - M.t - M.b, slot = pw / weeks.length;
        const x = (i: number) => M.l + slot * i + slot / 2, y = (v: number) => M.t + ph - v * ph;
        let d = '', pen = false;
        weeks.forEach((w, i) => { if (w.rate === null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(w.rate).toFixed(1)}`; pen = true; });
        return (
          <svg width={width} height={H} role="img" aria-labelledby={`${id}t ${id}d`}>
            <title id={`${id}t`}>Retention per week</title><desc id={`${id}d`}>{summary}</desc>
            {[0, 0.5, 1].map((v) => <g key={v}><line className="grid" x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} /><text className="axis" x={M.l - 6} y={y(v) + 4} textAnchor="end">{pct(v)}</text></g>)}
            <line className="avg" x1={M.l} x2={width - M.r} y1={y(desired)} y2={y(desired)} />
            <text className="axis goal-t" x={width - M.r} y={y(desired) - 4} textAnchor="end">desired {pct(desired)}</text>
            {d && <path className="line" d={d} />}
            {weeks.map((w, i) => (
              <g key={w.week}>
                {(weeks.length - 1 - i) % 3 === 0 && <text className="axis" x={x(i)} y={H - 6} textAnchor="middle">{i === weeks.length - 1 ? 'Now' : fmtDay(w.week)}</text>}
                {w.rate !== null && <circle className="dot" cx={x(i)} cy={y(w.rate)} r={3.5} />}
                <rect className="hit" x={M.l + i * slot} y={M.t} width={slot} height={ph} tabIndex={0} role="img" aria-label={label(i)}
                  onPointerMove={() => show(x(i) - 60, y(w.rate ?? 0) - 34, label(i))} onFocus={() => show(x(i) - 60, y(w.rate ?? 0) - 34, label(i))} onBlur={hide} onPointerLeave={hide} />
              </g>
            ))}
          </svg>
        );
      }}
    </ChartFrame>
  );
}
