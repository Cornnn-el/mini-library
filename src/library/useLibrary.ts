import { useCallback, useEffect, useRef, useState } from 'react';
import { db, ensureOnePage, type PageRow } from '../db/db';
import { SAVE_DEBOUNCE_MS } from '../config';
import { addPage, deletePageTree, movePage, setCover, setIcon, shiftPage } from './repo';
import { breadcrumb } from './tree';

/*
 * UI state that is only a convenience lives in localStorage, one key per island, so it never travels in a backup:
 *   ml:tree:<islandId>      JSON array of expanded page ids
 *   ml:lastPage:<islandId>  id of the page that was open last
 * Every access is wrapped: storage can be blocked or full, and the app must still work without it.
 */
const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };
const loadExpanded = (islandId: string): Set<string> => {
  try { const a = JSON.parse(read('ml:tree:' + islandId) ?? '[]'); return new Set(Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []); } catch { return new Set(); }
};

/** Page tree state for one island. Content is saved by the Editor; titles are saved here (debounced). */
export function useLibrary(islandId: string) {
  const [pages, setPages] = useState<PageRow[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const timers = useRef(new Map<string, number>());
  const pendingTitles = useRef(new Map<string, string>());
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  const flushTitles = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    pendingTitles.current.forEach((title, id) => void db.pages.update(id, { title, updatedAt: Date.now() }));
    pendingTitles.current.clear();
  }, []);

  useEffect(() => {
    let alive = true;
    setReady(false);
    if (!islandId) return;
    void ensureOnePage(islandId).then((rows) => {
      if (!alive) return;
      const last = read('ml:lastPage:' + islandId);
      const start = rows.find((r) => r.id === last) ?? [...rows].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      setPages(rows);
      setExpanded(loadExpanded(islandId));
      setCurrentId(start.id);
      setReady(true);
    });
    return () => { alive = false; flushTitles(); };
  }, [islandId, flushTitles]);

  const persistExpanded = useCallback((s: Set<string>) => { setExpanded(s); write('ml:tree:' + islandId, JSON.stringify([...s])); }, [islandId]);

  const select = useCallback((id: string) => {
    setCurrentId(id);
    write('ml:lastPage:' + islandId, id);
    // Show the chosen page in the tree: open every ancestor.
    const chain = breadcrumb(pagesRef.current, id).slice(0, -1).map((p) => p.id);
    if (chain.length) setExpanded((cur) => {
      if (chain.every((c) => cur.has(c))) return cur;
      const next = new Set([...cur, ...chain]);
      write('ml:tree:' + islandId, JSON.stringify([...next]));
      return next;
    });
  }, [islandId]);

  const toggle = useCallback((id: string) => {
    const next = new Set(expanded);
    if (!next.delete(id)) next.add(id);
    persistExpanded(next);
  }, [expanded, persistExpanded]);

  const create = useCallback(async (parentId: string | null = null) => {
    const page = await addPage(islandId, pagesRef.current, parentId);
    setPages((p) => [...p, page]);
    if (parentId) persistExpanded(new Set([...expanded, parentId]));
    setCurrentId(page.id);
    write('ml:lastPage:' + islandId, page.id);
    return page;
  }, [islandId, expanded, persistExpanded]);

  const rename = useCallback((id: string, title: string) => {
    setPages((p) => p.map((x) => (x.id === id ? { ...x, title } : x)));
    pendingTitles.current.set(id, title);
    clearTimeout(timers.current.get(id));
    timers.current.set(id, window.setTimeout(() => {
      timers.current.delete(id);
      const t = pendingTitles.current.get(id);
      pendingTitles.current.delete(id);
      if (t !== undefined) void db.pages.update(id, { title: t, updatedAt: Date.now() });
    }, SAVE_DEBOUNCE_MS));
  }, []);

  const reload = useCallback(async () => { setPages(await db.pages.where('islandId').equals(islandId).toArray()); }, [islandId]);

  const move = useCallback(async (id: string, parentId: string | null) => {
    flushTitles();
    await movePage(pagesRef.current, id, parentId);
    if (parentId) persistExpanded(new Set([...expanded, parentId]));
    await reload();
  }, [expanded, persistExpanded, reload, flushTitles]);

  const shift = useCallback(async (id: string, dir: -1 | 1) => { flushTitles(); await shiftPage(pagesRef.current, id, dir); await reload(); }, [reload, flushTitles]);

  const icon = useCallback(async (id: string, emoji: string) => { flushTitles(); await setIcon(id, emoji); await reload(); }, [reload, flushTitles]);
  const cover = useCallback(async (id: string, fileId: string | undefined) => { await setCover(id, fileId); await reload(); }, [reload]);

  /** Remove a page and its subpages. If that empties the island, a fresh first page is created. */
  const remove = useCallback(async (id: string) => {
    for (const x of [id, ...pagesRef.current.map((p) => p.id)]) { clearTimeout(timers.current.get(x)); timers.current.delete(x); pendingTitles.current.delete(x); }
    const before = pagesRef.current;
    const idx = before.findIndex((p) => p.id === id);
    const gone = new Set(await deletePageTree(id));
    const left = before.filter((p) => !gone.has(p.id));
    if (left.length === 0) {
      const rows = await ensureOnePage(islandId);
      setPages(rows); setCurrentId(rows[0].id); write('ml:lastPage:' + islandId, rows[0].id);
      return;
    }
    setPages(left);
    if (currentId && gone.has(currentId)) {
      const target = left[Math.min(idx, left.length - 1)];
      setCurrentId(target.id); write('ml:lastPage:' + islandId, target.id);
    }
  }, [islandId, currentId]);

  return { pages, currentId, expanded, ready, select, toggle, create, rename, remove, move, shift, icon, cover };
}
