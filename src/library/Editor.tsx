import { useCallback, useEffect, useRef } from 'react';
import type { PartialBlock } from '@blocknote/core';
import { en } from '@blocknote/core/locales';
import { AddBlockButton, DragHandleButton, SideMenu, SideMenuController, SuggestionMenuController, useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import { SAVE_DEBOUNCE_MS } from '../config';
import { db, type PageRow } from '../db/db';
import { resolveFileUrl, revokeFileUrls, saveFile } from '../db/files';
import { headingsOf, type Heading } from '../notes/extract';
import { mentionItems, NotesDragHandleMenu, slashItems } from '../notes/menus';
import { notesSchema } from '../notes/schema';
import { useTheme } from '../notes/useTheme';
import '../tracker/shared/shared.css';
import '../notes/notes.css';

const HINT = 'Press / for blocks';
const dictionary = { ...en, placeholders: { ...en.placeholders, default: HINT, emptyDocument: HINT } };

/** BlockNote editor for one page. Mount with key={page.id}: initial content is read once. */
export function Editor({ page, onHeadings }: { page: PageRow; onHeadings?: (h: Heading[]) => void }) {
  const night = useTheme((s) => s.resolved === 'night');
  const editor = useCreateBlockNote({
    schema: notesSchema,
    initialContent: page.content.length ? (page.content as PartialBlock[]) : undefined,
    dictionary,
    uploadFile: saveFile,
    resolveFileUrl,
  });

  const timer = useRef<number>(undefined);
  const latest = useRef<unknown[] | null>(null); // doc snapshot waiting to be written

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    if (!latest.current) return;
    const content = latest.current;
    latest.current = null;
    void db.pages.update(page.id, { content, updatedAt: Date.now() });
  }, [page.id]);

  const lastHeadings = useRef('');
  const reportHeadings = useCallback(() => {
    if (!onHeadings) return;
    const h = headingsOf(editor.document);
    const key = JSON.stringify(h);
    if (key !== lastHeadings.current) { lastHeadings.current = key; onHeadings(h); }
  }, [editor, onHeadings]);
  useEffect(reportHeadings, [reportHeadings]);

  const onChange = useCallback(() => {
    reportHeadings();
    latest.current = editor.document;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DEBOUNCE_MS);
  }, [editor, flush]);

  useEffect(() => {
    // 'ml:flush' is sent before a backup or restore so unsaved typing is written first.
    addEventListener('pagehide', flush);
    addEventListener('ml:flush', flush);
    return () => {
      removeEventListener('pagehide', flush);
      removeEventListener('ml:flush', flush);
      flush();
      revokeFileUrls();
    };
  }, [flush]);

  return (
    <BlockNoteView editor={editor} theme={night ? 'dark' : 'light'} onChange={onChange} slashMenu={false} sideMenu={false}>
      <SuggestionMenuController triggerCharacter="/" getItems={async (q) => slashItems(editor, q)} />
      <SuggestionMenuController triggerCharacter="@" getItems={(q) => mentionItems(editor, q, page.islandId, page.id)} />
      <SideMenuController sideMenu={(props) => (
        <SideMenu {...props}><AddBlockButton /><DragHandleButton {...props} dragHandleMenu={NotesDragHandleMenu} /></SideMenu>
      )} />
    </BlockNoteView>
  );
}
