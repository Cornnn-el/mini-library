import { PageGlyph } from './PageGlyph';
import { useMemo } from 'react';
import { backlinksOfPage, ensureNotesIndex, mentionsOfWord, useNotes } from './data';
import { useEffect } from 'react';
import { openPage } from './nav';

function usePageList(ids: (version: number) => string[]) {
  const pages = useNotes((s) => s.pages);
  const version = useNotes((s) => s.version);
  useEffect(() => { void ensureNotesIndex(); }, []);
  return useMemo(() => ids(version).map((id) => ({ id, p: pages.get(id) })).filter((x) => x.p).sort((a, b) => a.p!.title.localeCompare(b.p!.title)),
    // the index is not reactive on its own: `version` says it changed
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, pages]);
}

/** "Linked from": pages of this island that mention the open page. Collapsible, hidden when there are none. */
export function LinkedFrom({ pageId, islandId }: { pageId: string; islandId: string }) {
  const list = usePageList(() => backlinksOfPage(pageId, islandId));
  if (!list.length) return null;
  return (
    <details className="backlinks">
      <summary>Linked from ({list.length})</summary>
      <ul>{list.map(({ id, p }) => <li key={id}><button type="button" className="link" onClick={() => openPage(id)}><PageGlyph icon={p!.icon} /> {p!.title.trim() || 'Untitled'}</button></li>)}</ul>
    </details>
  );
}

/** "Mentioned in": pages that contain a chip for this word. Used in the word editor. */
export function MentionedIn({ wordId, islandId, onOpen, disabled }: { wordId: string; islandId: string; onOpen: (pageId: string) => void; disabled?: boolean }) {
  const list = usePageList(() => mentionsOfWord(wordId, islandId));
  if (!list.length) return null;
  return (
    <details className="backlinks">
      <summary>Mentioned in ({list.length})</summary>
      {disabled && <p className="help">Save the word first, then you can open these pages.</p>}
      <ul>{list.map(({ id, p }) => <li key={id}><button type="button" className="link" disabled={disabled} onClick={() => onOpen(id)}><PageGlyph icon={p!.icon} /> {p!.title.trim() || 'Untitled'}</button></li>)}</ul>
    </details>
  );
}
