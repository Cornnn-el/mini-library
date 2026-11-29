import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, type PageRow } from '../db/db';
import { useEscLayer } from '../tracker/shared/useEscLayer';
import { useApp } from '../store/app';
import { DataDialog } from '../backup/DataDialog';
import { useBackupStatus } from '../backup/status';
import { Editor } from './Editor';
import { Sidebar } from './Sidebar';
import { useLibrary } from './useLibrary';
import './library.css';

const VocabTab = lazy(() => import('../tracker/vocab/VocabTab'));
const ReviewTab = lazy(() => import('../tracker/review/ReviewTab'));
const ProgressTab = lazy(() => import('../tracker/progress/ProgressTab'));

type Tab = 'notes' | 'vocab' | 'review' | 'progress';
const TABS: { id: Tab; label: string; ready: boolean }[] = [
  { id: 'notes', label: 'Notes', ready: true },
  { id: 'vocab', label: 'Vocab', ready: true },
  { id: 'review', label: 'Review', ready: true },
  { id: 'progress', label: 'Progress', ready: true },
];

/** Full-screen 2D notes workspace shown inside the library building. */
export default function Library() {
  const { pages, currentId, select, create, rename, remove } = useLibrary();
  const exit = useApp((s) => s.exitLibrary);
  const page = pages.find((p) => p.id === currentId);
  const [navOpen, setNavOpen] = useState(false); // page drawer, only used on narrow screens

  const [tab, setTab] = useState<Tab>('notes');
  const [fresh, setFresh] = useState<PageRow | null>(null);
  // Words handed from Progress (weak words) to a free-practice session in Review.
  const [practice, setPractice] = useState<string[] | null>(null);
  const [dataOpen, setDataOpen] = useState(false);
  const backup = useBackupStatus();

  // Esc closes the drawer first, only then the library.
  useEscLayer(navOpen, () => setNavOpen(false));

  // The editor reads its content once, so hand it the saved copy from the database each time
  // it is about to mount (switching pages or coming back from another tab).
  useEffect(() => {
    if (tab !== 'notes' || !currentId) return;
    let alive = true;
    setFresh(null);
    void db.pages.get(currentId).then((row) => { if (alive && row) setFresh(row); });
    return () => { alive = false; };
  }, [tab, currentId]);

  const wide = tab === 'notes';

  return (
    <div className={'lib' + (wide ? '' : ' fullwidth')}>
      {wide && (
        <Sidebar
          pages={pages}
          currentId={currentId}
          open={navOpen}
          onSelect={(id) => { select(id); setNavOpen(false); }}
          onCreate={() => { void create(); setNavOpen(false); }}
          onRemove={remove}
        />
      )}
      {wide && navOpen && <div className="lib-scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />}
      <main className="lib-main">
        <div className="lib-bar">
          {wide && (
            <button className="nav-toggle" onClick={() => setNavOpen((v) => !v)} aria-expanded={navOpen}>
              Pages
            </button>
          )}
          <div className="tabs" role="tablist" aria-label="Library sections">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} disabled={!t.ready} title={t.ready ? undefined : 'Coming soon'}
                className={'tab' + (tab === t.id ? ' on' : '')} onClick={() => { setTab(t.id); setNavOpen(false); }}>
                {t.label}
              </button>
            ))}
          </div>
          <button className="data-btn" onClick={() => { setDataOpen(true); setNavOpen(false); }} aria-haspopup="dialog"
            title={backup.due ? `Last backup: ${backup.label}. A new backup is due.` : `Last backup: ${backup.label}`}>
            Data{backup.due && <span className="data-dot" role="img" aria-label="Backup due" />}
          </button>
          <button className="exit" onClick={() => void exit()}>Exit to street <span>Esc</span></button>
        </div>
        {tab === 'vocab' && <Suspense fallback={null}><VocabTab /></Suspense>}
        {tab === 'progress' && <Suspense fallback={null}><ProgressTab onPractice={(ids) => { setPractice(ids); setTab('review'); }} /></Suspense>}
        {tab === 'review' && <Suspense fallback={null}><ReviewTab onGoVocab={() => setTab('vocab')} practice={practice} onPracticeStarted={() => setPractice(null)} /></Suspense>}
        {tab === 'notes' && page && fresh && fresh.id === page.id && (
          <div className="lib-scroll">
            <article className="sheet">
              <input
                className="page-title"
                value={page.title}
                placeholder="Untitled"
                aria-label="Page title"
                onChange={(e) => rename(page.id, e.target.value)}
              />
              <Editor key={page.id} page={fresh} />
            </article>
          </div>
        )}
      </main>
      {/* In <body>, so it sits above the mini music bar. */}
      {dataOpen && createPortal(<DataDialog onClose={() => { setDataOpen(false); backup.refresh(); }} onBackedUp={backup.refresh} />, document.body)}
    </div>
  );
}
