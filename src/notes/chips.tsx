import { createReactInlineContentSpec } from '@blocknote/react';
import { useEffect } from 'react';
import { useIslands } from '../islands/store';
import { ArticleBadge } from '../tracker/shared/ArticleBadge';
import { ensureNotesIndex, useNotes } from './data';
import { resolvePageChip, resolveWordChip } from './links';
import { openPage, openWord } from './nav';
import { PageGlyph } from './PageGlyph';

/** Keyboard and mouse activation for a chip. Only a plain click or Enter/Space counts; Ctrl-click and middle click do nothing special. */
const press = (go: () => void) => ({
  role: 'link' as const, tabIndex: 0,
  onClick: (e: React.MouseEvent) => { e.preventDefault(); go(); },
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); go(); } },
});

function useReady() {
  useEffect(() => { void ensureNotesIndex(); }, []);
  return useNotes((s) => s.ready);
}

function PageChip({ id }: { id: string }) {
  const ready = useReady();
  const pages = useNotes((s) => s.pages);
  const island = useIslands((s) => s.activeId);
  if (!ready) return <span className="chip chip-page chip-wait">…</span>;
  const r = resolvePageChip(id, pages, island);
  if (r.deleted) return <span className="chip chip-page chip-gone" title="This page was deleted">{r.label}</span>;
  return <span className="chip chip-page" {...press(() => openPage(id))} title="Open page"><PageGlyph icon={r.icon} size={14} /> {r.label}</span>;
}

function WordChip({ id }: { id: string }) {
  const ready = useReady();
  const words = useNotes((s) => s.words);
  const island = useIslands((s) => s.activeId);
  if (!ready) return <span className="chip chip-word chip-wait">…</span>;
  const r = resolveWordChip(id, words, island);
  if (r.deleted) return <span className="chip chip-word chip-gone" title="This word was deleted">{r.label}</span>;
  return (
    <span className="chip chip-word" {...press(() => openWord(id))} title="Open word">
      <ArticleBadge article={r.article} /> <b>{r.lemma}</b>{r.meaning && <span className="chip-meaning"> · {r.meaning}</span>}
    </span>
  );
}

// Only the target id is stored. Title, icon, lemma and meaning are looked up at render time, so renames show up everywhere.
export const pageLink = createReactInlineContentSpec(
  { type: 'pageLink', propSchema: { pageId: { default: '' } }, content: 'none' },
  { render: ({ inlineContent }) => <PageChip id={inlineContent.props.pageId} /> },
);
export const wordLink = createReactInlineContentSpec(
  { type: 'wordLink', propSchema: { wordId: { default: '' } }, content: 'none' },
  { render: ({ inlineContent }) => <WordChip id={inlineContent.props.wordId} /> },
);
