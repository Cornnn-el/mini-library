import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, type PageRow } from '../db/db';
import { useEscLayer } from '../tracker/shared/useEscLayer';
import { useApp } from '../store/app';
import { DataDialog } from '../backup/DataDialog';
import { useBackupStatus } from '../backup/status';
import { IslandButton } from '../islands/IslandButton';
import { IslandPanel } from '../islands/IslandPanel';
import { useActiveIsland, useIslands, usePack } from '../islands/store';
import { LinkedFrom } from '../notes/Backlinks';
import type { Heading } from '../notes/extract';
import { OPEN_PAGE, OPEN_WORD } from '../notes/nav';
import { PageMenu } from '../notes/PageMenu';
import { Palette, type PaletteAction } from '../notes/Palette';
import { DEFAULT_SETTINGS, settingsOf, settingsPatch, type PageSettings } from '../notes/pageSettings';
import { ThemeButton } from '../notes/ThemeButton';
import { Toc } from '../notes/Toc';
import { useTheme } from '../notes/useTheme';
import { WordDrawer } from '../notes/WordDrawer';
import { Editor } from './Editor';
import { PageHeader } from './PageHeader';
import { Icon } from '../icons/Icon';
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
  const island = useActiveIsland();
  const pack = usePack();
  const { pages, currentId, ready, expanded, select, toggle, create, rename, remove, move, shift, icon, cover } = useLibrary(island?.id ?? '');
  const [islandsOpen, setIslandsOpen] = useState(false);
  const exit = useApp((s) => s.exitLibrary);
  const page = pages.find((p) => p.id === currentId);
  const [navOpen, setNavOpen] = useState(false); // page drawer, only used on narrow screens

  const [tab, setTab] = useState<Tab>('notes');
  const [fresh, setFresh] = useState<PageRow | null>(null);
  // Words handed from Progress (weak words) to a free-practice session in Review.
  const [practice, setPractice] = useState<string[] | null>(null);
  const [dataOpen, setDataOpen] = useState(false);
  const backup = useBackupStatus();

  // Notes extras: search palette, word drawer, page appearance, table of contents.
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [wordId, setWordId] = useState<string | null>(null);
  const [settings, setSettings] = useState<PageSettings>(DEFAULT_SETTINGS);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const pendingPage = useRef<string | null>(null); // a page to open once its island has loaded
  const theme = useTheme();

  /** Open a page, switching island first when it lives elsewhere. */
  const goPage = useCallback(async (id: string, islandId?: string) => {
    setTab('notes'); setPaletteOpen(false);
    if (islandId && islandId !== island?.id) {
      pendingPage.current = id;
      const r = await useIslands.getState().switchTo(islandId);
      if (!r.ok) pendingPage.current = null; // a review session is open
      return;
    }
    select(id);
  }, [island?.id, select]);
  const goWord = useCallback(async (id: string, islandId?: string) => {
    if (islandId && islandId !== island?.id && !(await useIslands.getState().switchTo(islandId)).ok) return;
    setWordId(id);
  }, [island?.id]);

  useEffect(() => {
    if (ready && pendingPage.current && pages.some((p) => p.id === pendingPage.current)) { select(pendingPage.current); pendingPage.current = null; }
  }, [ready, pages, select]);
  useEffect(() => {
    const page = (e: Event) => void goPage((e as CustomEvent<string>).detail);
    const word = (e: Event) => void goWord((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_PAGE, page); window.addEventListener(OPEN_WORD, word);
    return () => { window.removeEventListener(OPEN_PAGE, page); window.removeEventListener(OPEN_WORD, word); };
  }, [goPage, goWord]);
  // Ctrl+K / Cmd+K in the capture phase, so it also works inside the editor (where BlockNote would use it for links).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); setPaletteOpen((v) => !v); }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  const actions = useMemo<PaletteAction[]>(() => [
    { id: 'new', label: 'New page', run: () => { setTab('notes'); void create(null); } },
    { id: 'notes', label: 'Open Notes', run: () => setTab('notes') },
    { id: 'vocab', label: 'Open ' + pack.tabLabel, run: () => setTab('vocab') },
    { id: 'review', label: 'Open Review', run: () => setTab('review') },
    { id: 'progress', label: 'Open Progress', run: () => setTab('progress') },
    { id: 'dark', label: 'Toggle dark mode', run: theme.toggle },
    { id: 'system', label: 'Theme: follow system', run: () => theme.setPref('system') },
    { id: 'export', label: 'Export backup', run: () => setDataOpen(true) },
    { id: 'island', label: 'Switch island…', run: () => setIslandsOpen(true) },
  ], [create, pack.tabLabel, theme.toggle, theme.setPref]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeSettings = (c: Partial<PageSettings>) => {
    if (!page) return;
    setSettings((s) => ({ ...s, ...c }));
    void db.pages.update(page.id, { ...settingsPatch(c), updatedAt: Date.now() });
  };
  useEffect(() => { if (fresh) setSettings(settingsOf(fresh)); }, [fresh]);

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
  if (!island) return <div className="lib-loading" />;

  return (
    <div className={'lib' + (wide ? '' : ' fullwidth')}>
      {wide && (
        <Sidebar
          pages={pages}
          currentId={currentId}
          expanded={expanded}
          open={navOpen}
          onSelect={(id) => { select(id); setNavOpen(false); }}
          onToggle={toggle}
          onCreate={(parent) => { void create(parent); setNavOpen(false); }}
          onRename={rename}
          onRemove={(id) => void remove(id)}
          onMove={(id, parent) => void move(id, parent)}
          onShift={(id, dir) => void shift(id, dir)}
          onIcon={(id, emoji) => void icon(id, emoji)}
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
                {t.id === 'vocab' ? pack.tabLabel : t.label}
              </button>
            ))}
          </div>
          <IslandButton />
          <button className="bar-btn" onClick={() => setPaletteOpen(true)} aria-haspopup="dialog" title="Search (Ctrl+K)" aria-label="Search"><Icon name="search" /></button>
          <ThemeButton />
          <button className="data-btn" onClick={() => { setDataOpen(true); setNavOpen(false); }} aria-haspopup="dialog"
            title={backup.due ? `Last backup: ${backup.label}. A new backup is due.` : `Last backup: ${backup.label}`}>
            Data{backup.due && <span className="data-dot" role="img" aria-label="Backup due" />}
          </button>
          <button className="exit" onClick={() => void exit()}>Exit to street <span>Esc</span></button>
        </div>
        {tab === 'vocab' && <Suspense fallback={null}><VocabTab key={island.id} /></Suspense>}
        {tab === 'progress' && <Suspense fallback={null}><ProgressTab key={island.id} onPractice={(ids) => { setPractice(ids); setTab('review'); }} /></Suspense>}
        {tab === 'review' && <Suspense fallback={null}><ReviewTab key={island.id} onGoVocab={() => setTab('vocab')} practice={practice} onPracticeStarted={() => setPractice(null)} /></Suspense>}
        {tab === 'notes' && page && fresh && fresh.id === page.id && (
          <div className="lib-scroll" ref={scroller}>
            <div className="sheet-row">
              <article className={'sheet' + (settings.fullWidth ? ' wide' : '')} data-font={settings.fontStyle} data-small={settings.smallText || undefined}>
                <PageHeader page={page} pages={pages} islandName={island?.name ?? ''} onTitle={(t) => rename(page.id, t)}
                  onIcon={(e) => void icon(page.id, e)} onCover={(f) => void cover(page.id, f)} onSelect={select} onOpenIslands={() => setIslandsOpen(true)}
                  tools={<PageMenu settings={settings} onChange={changeSettings} />} />
                <Editor key={page.id} page={fresh} onHeadings={setHeadings} />
                <LinkedFrom pageId={page.id} islandId={island.id} />
              </article>
              {settings.toc && <Toc headings={headings} scroller={scroller} />}
            </div>
          </div>
        )}
      </main>
      {/* In <body>, so it sits above the mini music bar. */}
      {paletteOpen && createPortal(<Palette actions={actions} onClose={() => setPaletteOpen(false)} onOpenPage={(id, isl) => void goPage(id, isl)} onOpenWord={(id, isl) => void goWord(id, isl)} />, document.body)}
      {wordId && createPortal(<WordDrawer wordId={wordId} onClose={() => setWordId(null)} />, document.body)}
      {islandsOpen && <IslandPanel onClose={() => setIslandsOpen(false)} />}
      {dataOpen && createPortal(<DataDialog onClose={() => { setDataOpen(false); backup.refresh(); }} onBackedUp={backup.refresh} />, document.body)}
    </div>
  );
}
