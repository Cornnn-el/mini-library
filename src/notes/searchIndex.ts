import { fold } from '../tracker/vocab/search';

/** One word of a text: where it is in the original and how it is spelled with folding (case, umlauts, accents, ß). */
export interface Token { start: number; end: number; folded: string }

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) out.push({ start: m.index!, end: m.index! + m[0].length, folded: fold(m[0]) });
  return out;
}

const foldedQuery = (q: string) => tokenize(q).map((t) => t.folded);

/** [start, end) ranges of the words in `text` that begin with one of the (folded) query tokens. */
export function highlight(text: string, qTokens: string[]): [number, number][] {
  return tokenize(text).filter((t) => qTokens.some((q) => t.folded.startsWith(q))).map((t) => [t.start, t.end]);
}

export interface Snippet { text: string; marks: [number, number][] }

/** A window of about `width` characters around the first match, with marks relative to the window. */
export function snippet(text: string, qTokens: string[], width = 90): Snippet | undefined {
  const marks = highlight(text, qTokens);
  if (!marks.length) return undefined;
  const from = Math.max(0, marks[0][0] - Math.floor(width / 3));
  const to = Math.min(text.length, from + width);
  return { text: text.slice(from, to), marks: marks.filter(([a, b]) => a >= from && b <= to).map(([a, b]) => [a - from, b - from] as [number, number]) };
}

export type DocKind = 'page' | 'word';
export interface PageInput { id: string; islandId: string; title: string; body: string }
export interface WordInput { id: string; islandId: string; lemma: string; meaning: string; /** Everything else worth finding: examples, tags, notes, reading. */ extra: string }
export interface Hit { kind: DocKind; id: string; islandId: string; score: number; snippet?: Snippet }

// Weight of the field a token was found in; a whole-word match adds EXACT. Title and lemma beat meaning beat body.
const WEIGHT = { title: 100, lemma: 100, meaning: 50, extra: 20, body: 10 } as const;
type Field = keyof typeof WEIGHT;
const FIELDS = Object.keys(WEIGHT) as Field[];
const EXACT = 20;

interface Doc { kind: DocKind; id: string; islandId: string; body?: string; tokens: string[] }
const keyOf = (kind: DocKind, id: string) => kind + ':' + id;

/**
 * In-memory inverted index over pages and words of every island. Tokens are folded, so "uber" finds "über".
 * Updates touch only the changed document; the sorted token list used for prefix lookups is rebuilt lazily.
 */
export class SearchIndex {
  private docs = new Map<string, Doc>();
  private postings = new Map<string, Map<string, number>>(); // token -> doc key -> bit mask of fields
  private sorted: string[] | null = null;

  get size() { return this.docs.size; }

  clear() { this.docs.clear(); this.postings.clear(); this.sorted = null; }

  setPage(p: PageInput) { this.put('page', p.id, p.islandId, { title: p.title, body: p.body }, p.body); }
  setWord(w: WordInput) { this.put('word', w.id, w.islandId, { lemma: w.lemma, meaning: w.meaning, extra: w.extra }); }

  remove(kind: DocKind, id: string) {
    const key = keyOf(kind, id);
    const doc = this.docs.get(key);
    if (!doc) return;
    for (const t of doc.tokens) {
      const m = this.postings.get(t);
      if (m) { m.delete(key); if (!m.size) { this.postings.delete(t); this.sorted = null; } }
    }
    this.docs.delete(key);
  }

  removeIsland(islandId: string) {
    for (const d of [...this.docs.values()]) if (d.islandId === islandId) this.remove(d.kind, d.id);
  }

  private put(kind: DocKind, id: string, islandId: string, fields: Partial<Record<Field, string>>, body?: string) {
    this.remove(kind, id);
    const key = keyOf(kind, id);
    const seen = new Set<string>();
    for (const f of FIELDS) {
      const text = fields[f];
      if (!text) continue;
      const bit = 1 << FIELDS.indexOf(f);
      for (const t of tokenize(text)) {
        let m = this.postings.get(t.folded);
        if (!m) { m = new Map(); this.postings.set(t.folded, m); this.sorted = null; }
        m.set(key, (m.get(key) ?? 0) | bit);
        seen.add(t.folded);
      }
    }
    this.docs.set(key, { kind, id, islandId, body, tokens: [...seen] });
  }

  private tokenList() { return (this.sorted ??= [...this.postings.keys()].sort()); }

  /** Every document that has all query tokens (as prefixes), best first. */
  search(q: string, opt: { islandId?: string; limit?: number } = {}): Hit[] {
    const qs = foldedQuery(q);
    if (!qs.length) return [];
    const list = this.tokenList();
    let scores: Map<string, number> | null = null;
    for (const qt of qs) {
      const best = new Map<string, number>();
      let lo = 0, hi = list.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < qt) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < list.length && list[i].startsWith(qt); i++) {
        const bonus = list[i] === qt ? EXACT : 0;
        for (const [key, mask] of this.postings.get(list[i])!) {
          if (scores && !scores.has(key)) continue;
          let w = 0;
          for (let b = 0; b < FIELDS.length; b++) if (mask & (1 << b)) w = Math.max(w, WEIGHT[FIELDS[b]]);
          if (w + bonus > (best.get(key) ?? 0)) best.set(key, w + bonus);
        }
      }
      if (scores) for (const [key, s] of best) best.set(key, s + scores.get(key)!);
      scores = best;
      if (!scores.size) return [];
    }
    const hits: Hit[] = [];
    for (const [key, score] of scores!) {
      const d = this.docs.get(key)!;
      if (opt.islandId && d.islandId !== opt.islandId) continue;
      hits.push({ kind: d.kind, id: d.id, islandId: d.islandId, score });
    }
    hits.sort((a, b) => b.score - a.score);
    const out = hits.slice(0, opt.limit ?? 50);
    for (const h of out) { const d = this.docs.get(keyOf(h.kind, h.id))!; if (d.body) h.snippet = snippet(d.body, qs); }
    return out;
  }
}
