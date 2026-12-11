import type { Article } from '../db/db';

/** Which pages link to which pages and words. Derived from page content, never exported. */
export class LinkIndex {
  private out = new Map<string, { islandId: string; pages: string[]; words: string[] }>(); // source page -> its links
  private pageIn = new Map<string, Set<string>>(); // target page -> source pages
  private wordIn = new Map<string, Set<string>>(); // target word -> source pages

  set(pageId: string, islandId: string, links: { pages: string[]; words: string[] }) {
    this.remove(pageId);
    this.out.set(pageId, { islandId, pages: links.pages, words: links.words });
    for (const t of links.pages) add(this.pageIn, t, pageId);
    for (const t of links.words) add(this.wordIn, t, pageId);
  }

  remove(pageId: string) {
    const old = this.out.get(pageId);
    if (!old) return;
    for (const t of old.pages) drop(this.pageIn, t, pageId);
    for (const t of old.words) drop(this.wordIn, t, pageId);
    this.out.delete(pageId);
  }

  removeIsland(islandId: string) {
    for (const [id, o] of [...this.out]) if (o.islandId === islandId) this.remove(id);
  }

  clear() { this.out.clear(); this.pageIn.clear(); this.wordIn.clear(); }

  /** Pages that contain a link to `pageId` (not the page itself). With `islandId`, only sources in that island. */
  linkedFrom(pageId: string, islandId?: string): string[] {
    return this.sources(this.pageIn.get(pageId), islandId).filter((id) => id !== pageId);
  }

  mentionedIn(wordId: string, islandId?: string): string[] {
    return this.sources(this.wordIn.get(wordId), islandId);
  }

  private sources(set: Set<string> | undefined, islandId?: string): string[] {
    return [...(set ?? [])].filter((id) => !islandId || this.out.get(id)?.islandId === islandId);
  }
}

const add = (m: Map<string, Set<string>>, k: string, v: string) => { const s = m.get(k); if (s) s.add(v); else m.set(k, new Set([v])); };
const drop = (m: Map<string, Set<string>>, k: string, v: string) => { const s = m.get(k); if (s) { s.delete(v); if (!s.size) m.delete(k); } };

export interface PageInfo { title: string; icon?: string; islandId: string }
export interface WordInfo { lemma: string; article?: Article; meaning: string; islandId: string }
export type PageChip = { deleted: true; label: string } | { deleted: false; label: string; icon?: string };
export type WordChip = { deleted: true; label: string } | { deleted: false; article?: Article; lemma: string; meaning: string };
const DELETED = { deleted: true, label: 'deleted' } as const;

/** What a page chip shows right now. Chips store only the id, so renames show up and deletions are noticed. */
export function resolvePageChip(id: string, pages: ReadonlyMap<string, PageInfo>, islandId?: string): PageChip {
  const p = pages.get(id);
  if (!p || (islandId && p.islandId !== islandId)) return DELETED;
  return { deleted: false, label: p.title.trim() || 'Untitled', icon: p.icon };
}

export function resolveWordChip(id: string, words: ReadonlyMap<string, WordInfo>, islandId?: string): WordChip {
  const w = words.get(id);
  if (!w || (islandId && w.islandId !== islandId)) return DELETED;
  return { deleted: false, article: w.article, lemma: w.lemma, meaning: shortMeaning(w.meaning) };
}

/** First sense of a meaning ("to go; to walk" -> "to go"), cut to `max` characters. */
export function shortMeaning(meaning: string, max = 24): string {
  const first = meaning.split(/[;,/]/)[0].trim();
  return first.length > max ? first.slice(0, max).trimEnd() + '…' : first;
}
