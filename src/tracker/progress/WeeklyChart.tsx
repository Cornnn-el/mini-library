import type { Insights } from './insights';
import { ChartFrame } from './ChartFrame';
import { fmtDay, niceCeil } from './format';

const H = 190, M = { l: 34, r: 10, t: 14, b: 26 };

/** New words per week for the last 12 weeks: bars, the current week in a second colour, the average of the completed weeks as a dashed line. */
export function WeeklyChart({ ins }: { ins: Insights }) {
  const { weeks, average } = ins.weekly, total = weeks.reduce((s, w) => s + w.count, 0);
  const avgText = Number.isInteger(average) ? String(average) : average.toFixed(1);
  const label = (i: number) => `Week of ${fmtDay(weeks[i].week)}${i === weeks.length - 1 ? ' (this week so far)' : ''}: ${weeks[i].count} new word${weeks[i].count === 1 ? '' : 's'}`;
  const summary = `New words per week, last 12 weeks, weeks start on Monday. ${total} in total, ${avgText} per completed week on average. This week so far: ${weeks.at(-1)!.count}.`;
  return (
    <ChartFrame title="New words per week" summary={summary} empty={ins.tiles.total === 0 ? 'Add words to see weekly counts.' : undefined}
      note="The dashed line is the average of the 11 completed weeks. The current week (highlighted) is still running."
      table={{ head: ['Week starting', 'New words'], rows: [...weeks].reverse().map((w) => [w.week, w.count]) }}>
      {(width, show, hide, id) => {
        const max = niceCeil(Math.max(average, ...weeks.map((w) => w.count))), pw = Math.max(0, width - M.l - M.r), ph = H - M.t - M.b;
        const slot = pw / weeks.length, bw = Math.min(28, Math.max(4, slot - 4)), y = (v: number) => M.t + ph - (v / max) * ph;
        return (
          <svg width={width} height={H} role="img" aria-labelledby={`${id}t ${id}d`}>
            <title id={`${id}t`}>New words per week</title><desc id={`${id}d`}>{summary}</desc>
            {[0, max / 2, max].map((v) => <g key={v}><line className="grid" x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} /><text className="axis" x={M.l - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
            {weeks.map((w, i) => {
              const bx = M.l + i * slot + (slot - bw) / 2, h = w.count ? Math.max(2, (w.count / max) * ph) : 0, cur = i === weeks.length - 1;
              return (
                <g key={w.week}>
                  {h > 0 && <rect className={cur ? 'bar cur' : 'bar'} x={bx} y={M.t + ph - h} width={bw} height={h} rx={Math.min(4, bw / 2)} />}
                  {(weeks.length - 1 - i) % 3 === 0 && <text className="axis" x={bx + bw / 2} y={H - 6} textAnchor="middle">{cur ? 'Now' : fmtDay(w.week)}</text>}
                  <rect className="hit" x={M.l + i * slot} y={M.t} width={slot} height={ph} tabIndex={0} role="img" aria-label={label(i)}
                    onPointerMove={() => show(bx - 50, y(w.count) - 34, label(i))} onFocus={() => show(bx - 50, y(w.count) - 34, label(i))} onBlur={hide} onPointerLeave={hide} />
                </g>
              );
            })}
            <line className="avg" x1={M.l} x2={width - M.r} y1={y(average)} y2={y(average)} />
            <text className="axis goal-t" x={width - M.r} y={y(average) - 4} textAnchor="end">avg {avgText}</text>
          </svg>
        );
      }}
    </ChartFrame>
  );
}
