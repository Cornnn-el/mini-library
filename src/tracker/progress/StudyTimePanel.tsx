import { ChartFrame } from './ChartFrame';
import type { Insights } from './insights';

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`);

/** Total study time (review time plus logged minutes) and the logged minutes per category as horizontal bars. */
export function StudyTimePanel({ ins }: { ins: Insights }) {
  const t = ins.time, max = Math.max(1, ...t.byCategory.map((c) => c.minutes));
  const summary = `Total study time ${t.hours} hours: ${hm(t.reviewMin)} of card reviews and ${hm(t.loggedMin)} logged by hand.${t.byCategory.length ? ` Most logged: ${[...t.byCategory].sort((a, b) => b.minutes - a.minutes)[0].label}.` : ''}`;
  const lead = <ul className="pg-tiles small"><li className="tile"><b>{t.hours}</b><span>hours in total</span><small>{hm(t.reviewMin)} reviews · {hm(t.loggedMin)} logged</small></li></ul>;
  return (
    <ChartFrame title="Total study time" summary={summary} lead={lead} empty={t.totalMin === 0 ? 'Review cards or log study time to see your total.' : undefined}
      note="The bars show the minutes you logged by hand, per category."
      table={{ head: ['Category', 'Minutes'], rows: [['Card reviews', t.reviewMin], ...t.byCategory.map((c) => [c.label, c.minutes])] }}>
      {() => t.byCategory.length === 0 ? <p className="help">Nothing logged by hand yet.</p> : (
        <ul className="hbars">
          {t.byCategory.map((c) => (
            <li key={c.id} tabIndex={0} aria-label={`${c.label}: ${hm(c.minutes)}`}>
              <span>{c.label}</span><i className="hbar"><u style={{ width: `${(c.minutes / max) * 100}%` }} /></i><b>{hm(c.minutes)}</b>
            </li>
          ))}
        </ul>
      )}
    </ChartFrame>
  );
}
