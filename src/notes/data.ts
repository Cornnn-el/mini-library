import { create } from 'zustand';
import { db, type PageRow, type VocabRow } from '../db/db';
import { linkTargets, plainText, type ChipRef } from './extract';
import { LinkIndex, type PageInfo, type WordInfo } from './links';
import { SearchIndex, type Hit } from './searchIndex';

/*
 * Derived data, never exported: a search index and a backlink index over every page and word of every island,
 * plus the small title/lemma tables that chips read at render time. Built once, on first use, then kept current by
 * Dexie hooks on the pages and vocab tables (so edits, imports of single rows and island deletes all arrive).
 * Table.clear() fires no row hooks, so a restore calls resetNotesIndex().
 */

interface NotesState {
  ready: boolean;
  /** Bumped on every change; components that list backlinks or recent pages depend on it. */
  version: number;
  pages: ReadonlyMap<string, PageInfo & { updatedAt: number }>;
  words: ReadonlyMap<string, WordInfo>;
}

export const useNotes = create<NotesState>(() => ({ ready: false, version: 0, pages: new Map(), words: new Map() }));

const search = new SearchIndex();
const links = new LinkIndex();
let started: Promise<void> | null = null;
let built = false;

const chipText = (c: ChipRef) => {
  const s = useNotes.getState();
  return 'pageId' in c ? s.pages.get(c.pageId)?.title ?? '' : s.words.get(c.wordId)?.lemma ?? '';
};
const wordExtra = (v: VocabRow) => [v.reading, v.plural, v.notes, v.tags.join(' '), v.examples.map((e) => e.de + ' ' + (e.tr ?? '')).join(' ')].filter(Boolean).join(' ');

function indexPage(p: PageRow) {
  search.setPage({ id: p.id, islandId: p.islandId, title: p.title, body: plainText(p.content, chipText) });
  links.set(p.id, p.islandId, linkTargets(p.content));
}
const indexWord = (v: VocabRow) => search.setWord({ id: v.id, islandId: v.islandId, lemma: v.lemma, meaning: v.meaning, extra: wordExtra(v) });
const pageInfo = (p: PageRow) => ({ title: p.title, icon: p.icon, islandId: p.islandId, updatedAt: p.updatedAt });
const wordInfo = (v: VocabRow): WordInfo => ({ lemma: v.lemma, article: v.article, meaning: v.meaning, islandId: v.islandId });

function apply(fn: (s: NotesState) => Partial<NotesState>) {
  useNotes.setState((s) => ({ ...fn(s), version: s.version + 1 }));
}

function onPage(p: PageRow | null, id: string) {
  if (!built) return;
  if (p) indexPage(p); else { search.remove('page', id); links.remove(id); }
  apply((s) => { const m = new Map(s.pages); if (p) m.set(id, pageInfo(p)); else m.delete(id); return { pages: m }; });
}
function onWord(v: VocabRow | null, id: string) {
  if (!built) return;
  if (v) indexWord(v); else search.remove('word', id);
  apply((s) => { const m = new Map(s.words); if (v) m.set(id, wordInfo(v)); else m.delete(id); return { words: m }; });
}

// Registered once when this module loads. Each handler runs after the write succeeded.
db.pages.hook('creating', function (id, obj) { this.onsuccess = () => onPage(obj, id); });
db.pages.hook('updating', function (mods, id, obj) { this.onsuccess = (row: PageRow) => onPage(row ?? ({ ...obj, ...mods } as PageRow), id); });
db.pages.hook('deleting', function (id) { this.onsuccess = () => onPage(null, id); });
db.vocab.hook('creating', function (id, obj) { this.onsuccess = () => onWord(obj, id); });
db.vocab.hook('updating', function (mods, id, obj) { this.onsuccess = (row: VocabRow) => onWord(row ?? ({ ...obj, ...mods } as VocabRow), id); });
db.vocab.hook('deleting', function (id) { this.onsuccess = () => onWord(null, id); });

/** Build the indexes on first use. Resolves when searching and backlinks are ready. */
export function ensureNotesIndex(): Promise<void> {
  return (started ??= (async () => {
    const [pages, words] = await Promise.all([db.pages.toArray(), db.vocab.toArray()]);
    // Chips are written into the page text by title, so the title table must exist before pages are indexed.
    useNotes.setState({ pages: new Map(pages.map((p) => [p.id, pageInfo(p)])), words: new Map(words.map((v) => [v.id, wordInfo(v)])) });
    pages.forEach(indexPage);
    words.forEach(indexWord);
    built = true;
    useNotes.setState((s) => ({ ready: true, version: s.version + 1 }));
  })());
}

/** Forget everything and rebuild on the next use. Call after a backup restore replaced the tables. */
export function resetNotesIndex() {
  search.clear(); links.clear();
  built = false; started = null;
  useNotes.setState((s) => ({ ready: false, pages: new Map(), words: new Map(), version: s.version + 1 }));
}

export const notesSearch = (q: string, opt: { islandId?: string; limit?: number } = {}): Hit[] => search.search(q, opt);
export const backlinksOfPage = (pageId: string, islandId?: string) => links.linkedFrom(pageId, islandId);
export const mentionsOfWord = (wordId: string, islandId?: string) => links.mentionedIn(wordId, islandId);
