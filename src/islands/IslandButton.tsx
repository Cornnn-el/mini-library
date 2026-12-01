import { useState } from 'react';
import { themeFor } from '../themes/themes';
import { IslandPanel } from './IslandPanel';
import { useActiveIsland } from './store';

/** Library top-bar button: current island swatch and name. Opens the island panel. */
export function IslandButton({ className = '' }: { className?: string }) {
  const island = useActiveIsland();
  const [open, setOpen] = useState(false);
  if (!island) return null;
  const sw = themeFor(island.themeId).swatch;
  return (
    <>
      <button type="button" className={'isl-btn ' + className} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Island: ${island.name}. Open island list`}>
        <span className="isl-sw" aria-hidden="true">{sw.slice(0, 3).map((c) => <i key={c} style={{ background: c }} />)}</span>
        <span className="isl-btn-name">{island.name}</span>
      </button>
      {open && <IslandPanel onClose={() => setOpen(false)} />}
    </>
  );
}
