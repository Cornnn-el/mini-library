import { useCallback, useEffect, useRef } from 'react';
import type { PartialBlock } from '@blocknote/core';
import { en } from '@blocknote/core/locales';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import { SAVE_DEBOUNCE_MS } from '../config';
import { db, type PageRow } from '../db/db';
import { resolveFileUrl, revokeFileUrls, saveFile } from '../db/files';

const HINT = 'Press / for blocks';
const dictionary = { ...en, placeholders: { ...en.placeholders, default: HINT, emptyDocument: HINT } };

/** BlockNote editor for one page. Mount with key={page.id}: initial content is read once. */
export function Editor({ page }: { page: PageRow }) {
  const editor = useCreateBlockNote({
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

  const onChange = useCallback(() => {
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

  return <BlockNoteView editor={editor} theme="light" onChange={onChange} />;
}
