import { lazy, Suspense, useEffect } from 'react';
import { useApp } from './store/app';
import { World } from './world/World';
import { Hud } from './world/Hud';
import { Player } from './player/Player';
import { hasEscLayer } from './tracker/shared/escLayers';
import { persistOnFirstInteraction } from './backup/status';
import { useIslands } from './islands/store';

// BlockNote + Mantine are heavy: load them only when the library is needed.
const loadLibrary = () => import('./library/Library');
const Library = lazy(loadLibrary);

export default function App() {
  const mode = useApp((s) => s.mode);
  const loading = useApp((s) => s.loading);
  const fading = useApp((s) => s.fading);

  useEffect(() => persistOnFirstInteraction(), []);
  // Load islands first: the street theme, the sign and every tab read the open island from here.
  useEffect(() => { void useIslands.getState().init(); }, []);

  useEffect(() => {
    // Prefetch the library chunk once the street has settled.
    const id = setTimeout(() => void loadLibrary(), 1500);
    // Esc leaves the library, unless the editor or a dialog or drawer is using it to close something.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (useApp.getState().mode !== 'library') return;
      if (document.querySelector('.bn-suggestion-menu, .mantine-Popover-dropdown, .mantine-Menu-dropdown')) return;
      if (hasEscLayer()) return;
      void useApp.getState().exitLibrary();
    };
    addEventListener('keydown', onKey);
    return () => { clearTimeout(id); removeEventListener('keydown', onKey); };
  }, []);

  return (
    <>
      <World />
      <Hud />
      <Player />
      {mode === 'library' && (
        <Suspense fallback={<div className="lib-loading" />}>
          <Library />
        </Suspense>
      )}
      <div className={'fade' + (fading ? ' on' : '')} aria-hidden="true" />
      {loading && <div className="travel-loading" role="status">{loading}</div>}
    </>
  );
}
