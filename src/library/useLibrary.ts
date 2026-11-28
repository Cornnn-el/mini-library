import { useCallback, useEffect, useRef, useState } from 'react';
import { db, ensureOnePage, newPage, type PageRow } from '../db/db';
import { SAVE_DEBOUNCE_MS } from '../config';

/** Page list state. Content is saved by the Editor; titles are saved here (debounced). */
export function useLibrary() {
  const [pages, setPages] = useState<PageRow[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const timers = useRef(new Map<string, number>());
  const pendingTitles = useRef(new Map<string, string>());

  const flushTitles = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    pendingTitles.current.forEach((title, id) => void db.pages.update(id, { title, updatedAt: Date.now() }));
    pendingTitles.current.clear();
  }, []);

  useEffect(() => {
    let alive = true;
    ensureOnePage().then((rows) => {
      if (!alive) return;
      setPages(rows);
      setCurrentId([...rows].sort((a, b) => b.updatedAt - a.updatedAt)[0].id); // reopen last edited
    });
    return () => { alive = false; flushTitles(); };
  }, [flushTitles]);

  const create = useCallback(async () => {
    const page = newPage();
    await db.pages.add(page);
    setPages((p) => [...p, page]);
    setCurrentId(page.id);
  }, []);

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

  const remove = useCallback(async (id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    pendingTitles.current.delete(id);
    await db.pages.delete(id);
    const left = pages.filter((p) => p.id !== id);
    if (left.length === 0) {
      const fresh = newPage('First page');
      await db.pages.add(fresh);
      setPages([fresh]);
      setCurrentId(fresh.id);
      return;
    }
    setPages(left);
    if (id === currentId) {
      const idx = pages.findIndex((p) => p.id === id);
      setCurrentId(left[Math.min(idx, left.length - 1)].id);
    }
  }, [pages, currentId]);

  return { pages, currentId, select: setCurrentId, create, rename, remove };
}
