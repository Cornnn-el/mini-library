import { useEffect, useRef, useState } from 'react';
import { COMPASS_HALF, compassEntries, markerPosition, type CompassEntry } from './compass';
import { SEA_FX } from '../config';
import { nearestArrow } from './fx';
import { boat, seaData } from './state';
import { UNCHARTED_ID } from './uncharted';

/** Compass strip: where every island's dock is relative to the bow, with its name and distance in meters. The uncharted island shows as "?"; far from everything, an arrow points at the nearest dock. */
export function Compass() {
  const [entries, setEntries] = useState<CompassEntry[]>([]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tick = () => setEntries(compassEntries(boat, boat.heading, seaData.docks));
    tick();
    const id = setInterval(tick, 120);
    return () => clearInterval(id);
  }, []);
  // Greedy rows, nearest island first: a label that fits on no row is dropped (its island is farther than the ones shown).
  const wpx = (e: CompassEntry) => (e.name.length + String(e.distance).length + 4) * 7.5 + 14;
  const stripW = box.current?.clientWidth || 400;
  const ends: number[] = [-1e9, -1e9];
  const placed: { e: CompassEntry; frac: number; edge: 'left' | 'right' | null; side: 'left' | 'right' | null; row: number }[] = [];
  for (const e of entries) {
    const m = markerPosition(e.bearing), w = wpx(e);
    const side = m.edge ?? (m.frac > 0.8 ? 'right' : m.frac < 0.2 ? 'left' : null); // keep labels inside the strip
    const x = m.frac * stripW, l = side === 'left' ? x : side === 'right' ? x - w : x - w / 2;
    const row = ends.findIndex((end) => l > end + 4);
    if (row < 0) continue;
    ends[row] = l + w;
    placed.push({ e, ...m, side, row });
  }
  const arrow = nearestArrow(entries, SEA_FX.compassArrowFarM);
  return (
    <>
      <div className="compass" ref={box} role="img" aria-label="Compass: direction and distance to each island's dock">
        <div className="cp-tick" style={{ left: '50%' }} />
        {[-90, -45, 45, 90].map((d) => <div key={d} className="cp-minor" style={{ left: `${50 + (d / (COMPASS_HALF * 180 / Math.PI)) * 50}%` }} />)}
        {placed.map((p) => (
          <div key={p.e.id} className={'cp-m' + (p.side ? ' edge-' + p.side : '') + (p.e.id === UNCHARTED_ID ? ' unk' : '')} style={{ left: `${p.frac * 100}%`, top: 4 + p.row * 20 }}>
            {p.edge === 'left' && '‹ '}{p.e.name} <b>{p.e.distance} m</b>{p.edge === 'right' && ' ›'}
          </div>
        ))}
      </div>
      {arrow && (
        <div className="cp-arrow" role="status">
          <span className="cp-arrow-glyph" style={{ transform: `rotate(${Math.round((arrow.bearing * 180) / Math.PI)}deg)` }} aria-hidden="true">↑</span>
          Nearest: {arrow.id === UNCHARTED_ID ? 'uncharted island' : arrow.name} <b>{arrow.distance} m</b>
        </div>
      )}
    </>
  );
}
