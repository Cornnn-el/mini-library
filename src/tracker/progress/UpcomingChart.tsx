import { ChartFrame } from './ChartFrame';
import { fmtDay, niceCeil } from './format';
import type { Insights } from './insights';

const H = 190, M = { l: 34, r: 10, t: 14, b: 26 };

/** Cards due on each of the next 14 days (today first), with the overdue cards as their own first bar. */
export function UpcomingChart({ ins }: { ins: Insights }) {
  const u = ins.upcoming;
  const bars = [{ key: 'overdue', text: 'Overdue', count: u.overdue }, ...u.days.map((d, i) => ({ key: d.key, text: i === 0 ? 'Today' : fmtDay(d.key), count: d.count }))];
  const label = (b: typeof bars[number]) => `${b.key === 'overdue' ? 'Overdue' : b.text}: ${b.count} card${b.count === 1 ? '' : 's'} due`;
  const summary = `Cards due, overdue and the next 14 days starting today. ${u.overdue} overdue, ${u.days[0].count} today, ${u.tomorrow} tomorrow, ${u.total} in total.`;
  const lead = <ul className="pg-tiles small"><li className="tile"><b>{u.tomorrow}</b><span>due tomorrow</span><small>{u.overdue ? `${u.overdue} overdue now` : 'nothing overdue'}</small></li></ul>;
  return (
    <ChartFrame title="Upcoming reviews" summary={summary} lead={lead} empty={u.total === 0 ? 'No cards are scheduled yet. Review a few cards and they will show up here.' : undefined}
      note="Days follow the same rollover hour as Review. Cards you have not started and suspended cards are not counted."
      table={{ head: ['Day', 'Cards due'], rows: bars.map((b) => [b.key === 'overdue' ? 'Overdue' : b.key, b.count]) }}>
      {(width, show, hide, id) => {
        const max = niceCeil(Math.max(...bars.map((b) => b.count))), pw = Math.max(0, width - M.l - M.r), ph = H - M.t - M.b;
        const slot = pw / bars.length, bw = Math.min(24, Math.max(4, slot - 3)), y = (v: number) => M.t + ph - (v / max) * ph;
        return (
          <svg width={width} height={H} role="img" aria-labelledby={`${id}t ${id}d`}>
            <title id={`${id}t`}>Upcoming reviews</title><desc id={`${id}d`}>{summary}</desc>
            {[0, max / 2, max].map((v) => <g key={v}><line className="grid" x1={M.l} x2={width - M.r} y1={y(v)} y2={y(v)} /><text className="axis" x={M.l - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>)}
            {bars.map((b, i) => {
              const bx = M.l + i * slot + (slot - bw) / 2, h = b.count ? Math.max(2, (b.count / max) * ph) : 0;
              return (
                <g key={b.key}>
                  {h > 0 && <rect className={b.key === 'overdue' ? 'bar late' : 'bar'} x={bx} y={M.t + ph - h} width={bw} height={h} rx={Math.min(4, bw / 2)} />}
                  {(i === 0 || (i >= 3 && (i - 3) % 3 === 0)) && <text className="axis" x={i === 0 ? M.l : bx + bw / 2} y={H - 6} textAnchor={i === 0 ? 'start' : 'middle'}>{i === 0 ? 'Overdue' : b.text}</text>}
                  <rect className="hit" x={M.l + i * slot} y={M.t} width={slot} height={ph} tabIndex={0} role="img" aria-label={label(b)}
                    onPointerMove={() => show(bx - 50, y(b.count) - 34, label(b))} onFocus={() => show(bx - 50, y(b.count) - 34, label(b))} onBlur={hide} onPointerLeave={hide} />
                </g>
              );
            })}
          </svg>
        );
      }}
    </ChartFrame>
  );
}
