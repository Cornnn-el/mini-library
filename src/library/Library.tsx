import { useEffect, useState } from 'react';
import { useApp } from '../store/app';
import { Editor } from './Editor';
import { Sidebar } from './Sidebar';
import { useLibrary } from './useLibrary';
import './library.css';

/** Full-screen 2D notes workspace shown inside the library building. */
export default function Library() {
  const { pages, currentId, select, create, rename, remove } = useLibrary();
  const exit = useApp((s) => s.exitLibrary);
  const page = pages.find((p) => p.id === currentId);
  const [navOpen, setNavOpen] = useState(false); // page drawer, only used on narrow screens

  // Esc closes the drawer first (App skips its own Esc while the drawer is open).
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [navOpen]);

  return (
    <div className="lib">
      <Sidebar
        pages={pages}
        currentId={currentId}
        open={navOpen}
        onSelect={(id) => { select(id); setNavOpen(false); }}
        onCreate={() => { void create(); setNavOpen(false); }}
        onRemove={remove}
      />
      {navOpen && <div className="lib-scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <main className="lib-main">
        <div className="lib-bar">
          <button className="nav-toggle" onClick={() => setNavOpen((v) => !v)} aria-expanded={navOpen}>
            Pages
          </button>
          <button className="exit" onClick={() => void exit()}>Exit to street <span>Esc</span></button>
        </div>
        {page && (
          <div className="lib-scroll">
            <article className="sheet">
              <input
                className="page-title"
                value={page.title}
                placeholder="Untitled"
                aria-label="Page title"
                onChange={(e) => rename(page.id, e.target.value)}
              />
              <Editor key={page.id} page={page} />
            </article>
          </div>
        )}
      </main>
    </div>
  );
}
