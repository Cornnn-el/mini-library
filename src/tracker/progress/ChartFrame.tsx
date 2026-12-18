import { useId, useState, type ReactNode } from 'react';
import { ChartTip } from './ChartTip';
import { useWidth } from './useWidth';

export type Show = (x: number, y: number, text: string) => void;
export interface TableData { head: string[]; rows: (string | number)[][] }

/** x of a pointer inside an svg, in the svg's own pixels. */
export const localX = (e: { clientX: number; currentTarget: SVGElement }) => e.clientX - (e.currentTarget.ownerSVGElement ?? (e.currentTarget as SVGSVGElement)).getBoundingClientRect().left;

/**
 * The shell every new chart shares: title, a visible text summary, an optional lead (tiles, range switch), the plot at its real width,
 * a note, and "Show as table". `children` draws the plot; `show` puts a label on the plot, and the same call runs on hover and on keyboard focus.
 */
export function ChartFrame({ title, summary, note, empty, lead, table, children }: {
  title: string; summary: string; note?: string; empty?: string; lead?: ReactNode; table: TableData;
  children: (width: number, show: Show, hide: () => void, id: string) => ReactNode;
}) {
  const [box, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  const show: Show = (x, y, text) => setTip({ x: Math.min(Math.max(0, width - 190), Math.max(0, x)), y: Math.max(0, y), text });
  return (
    <figure className="chart" ref={box}>
      <figcaption className="chart-head">
        <h3>{title}</h3>
        {!empty && <button type="button" className="btn small" aria-pressed={asTable} onClick={() => setAsTable((t) => !t)}>{asTable ? 'Show chart' : 'Show as table'}</button>}
      </figcaption>
      {lead}
      {empty ? <p className="help chart-empty">{empty}</p> : <p className="chart-sum">{summary}</p>}
      {!empty && !asTable && width > 0 && <div className="plot" onPointerLeave={() => setTip(null)}>{children(width, show, () => setTip(null), id)}<ChartTip tip={tip} /></div>}
      {!empty && asTable && (
        <div className="tbl-wrap"><table className="pg-table">
          <caption className="sr-only">{summary}</caption>
          <thead><tr>{table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody>
        </table></div>
      )}
      {!empty && note && <p className="help chart-note">{note}</p>}
    </figure>
  );
}
