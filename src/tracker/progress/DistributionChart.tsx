import { ChartFrame } from './ChartFrame';
import type { Dist } from './distribution';

const BAR = 26, GAP = 2;
/** Fixed colours for the meaningful categories, the numbered palette (progress.css) for the rest. Names and numbers are always written out in the legend, so colour is never the only cue. */
const FIXED: Record<string, string> = {
  new: 'var(--cat9)', learning: 'var(--cat2)', young: 'var(--cat8)', mature: 'var(--cat0)', suspended: 'var(--cat7)',
  der: 'var(--der)', die: 'var(--die)', das: 'var(--das)', none: 'var(--cat9)',
};
const colour = (d: Dist, id: string, i: number) => (d.id === 'status' || d.id === 'article' ? FIXED[id] : `var(--cat${i % 10})`);
const pc = (n: number) => `${n < 10 && n % 1 ? n.toFixed(1) : Math.round(n)}%`;

/** One stacked horizontal bar per distribution (status, type, level, article or tags), each with a legend of counts and percentages. */
export function DistributionChart({ dist, tagsNote }: { dist: Dist[]; tagsNote: boolean }) {
  const label = (d: Dist, s: Dist['slices'][number]) => `${d.title}: ${s.label}, ${s.count} ${d.id === 'tags' ? (s.count === 1 ? 'use' : 'uses') : s.count === 1 ? 'word' : 'words'}, ${pc(s.pct)}`;
  const summary = dist.length ? `How your words are spread: ${dist.map((d) => `${d.title.toLowerCase()} (${d.slices.map((s) => `${s.label} ${s.count}`).join(', ')})`).join('; ')}.` : '';
  return (
    <ChartFrame title="Distribution" summary={summary} empty={dist.length === 0 ? 'Add words to see how they are spread.' : undefined}
      note={tagsNote ? 'A word can carry several tags, so tag percentages are shares of the tag uses shown.' : undefined}
      table={{ head: ['Group', 'Category', 'Count', 'Share'], rows: dist.flatMap((d) => d.slices.map((s) => [d.title, s.label, s.count, pc(s.pct)])) }}>
      {(width, show, hide) => (
        <div className="dist">
          {dist.map((d) => {
            let x = 0;
            return (
              <div key={d.id} className="dist-row">
                <h4>{d.title} <small>{d.total} {d.id === 'tags' ? 'uses' : 'words'}</small></h4>
                <svg width={width} height={BAR} role="img" aria-label={`${d.title}: ${d.slices.map((s) => `${s.label} ${s.count}`).join(', ')}`}>
                  {d.slices.map((s, i) => {
                    const w = (s.count / d.total) * width, sx = x; x += w;
                    return <rect key={s.id} className="seg" x={sx} y={0} width={Math.max(0, w - (i < d.slices.length - 1 ? GAP : 0))} height={BAR} style={{ fill: colour(d, s.id, i) }}
                      tabIndex={0} role="img" aria-label={label(d, s)} onPointerMove={() => show(Math.min(sx, width - 190), BAR + 4, label(d, s))} onFocus={() => show(Math.min(sx, width - 190), BAR + 4, label(d, s))} onBlur={hide} onPointerLeave={hide} />;
                  })}
                </svg>
                <ul className="dist-legend">
                  {d.slices.map((s, i) => <li key={s.id}><i className="sw" style={{ background: colour(d, s.id, i) }} />{s.label} <b>{s.count}</b> <span>{pc(s.pct)}</span></li>)}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </ChartFrame>
  );
}
