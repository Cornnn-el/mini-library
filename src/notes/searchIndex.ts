import { fold } from '../tracker/vocab/search';

/** One word of a text: where it is in the original and how it is spelled with folding (case, umlauts, accents, ß). */
export interface Token { start: number; end: number; folded: string }

export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) out.push({ start: m.index!, end: m.index! + m[0].length, folded: fold(m[0]) });
  return out;
}

/** A search query: a literal when it holds any character that is not a letter, digit or space, otherwise folded word tokens. */
export interface ParsedQuery { literal?: string; tokens: string[] }

export function parseQuery(q: string): ParsedQuery {
  const t = q.trim();
  if (/[^\p{L}\p{N}\s]/u.test(t)) return { literal: t, tokens: [] };
  return { tokens: tokenize(t).map((x) => x.folded) };
}

/** The one predicate for word queries: whole word for a one-letter token, prefix otherwise. Search and highlight both use it. */
const tokenMatches = (word: string, qt: string) => (qt.length === 1 ? word === qt : word.startsWith(qt));

/** Fold one character at a time so every folded character can be traced back to the original text (ß -> ss, ü -> u). */
function foldChars(text: string, withMap: true): { f: string; from: number[]; to: number[] };
function foldChars(text: string, withMap?: false): string;
function foldChars(text: string, withMap?: boolean) {
  let f = '';
  const from: number[] = [], to: number[] = [];
  let i = 0;
  for (const ch of text) {
    const next = i + ch.length;
    const out = ch.charCodeAt(0) < 128 ? ch.toLowerCase() : fold(ch);
    f += out;
    if (withMap) for (let k = 0; k < out.length; k++) { from.push(i); to.push(next); }
    i = next;
  }
  return withMap ? { f, from, to } : f;
}

function literalRanges(text: string, literal: string): [number, number][] {
  const needle = foldChars(literal);
  if (!needle) return [];
  const { f, from, to } = foldChars(text, true);
  const out: [number, number][] = [];
  for (let at = f.indexOf(needle); at >= 0; at = f.indexOf(needle, at + needle.length)) out.push([from[at], to[at + needle.length - 1]]);
  return out;
}

/** [start, end) ranges in `text` that match the query: its literal, or the words that match a query token. */
export function highlight(text: string, q: ParsedQuery): [number, number][] {
  if (q.literal !== undefined) return literalRanges(text, q.literal);
  return tokenize(text).filter((t) => q.tokens.some((qt) => tokenMatches(t.folded, qt))).map((t) => [t.start, t.end]);
}

export interface Snippet { text: string; marks: [number, number][] }

/** A window of about `width` characters around the first match, with marks relative to the window. */
export function snippet(text: string, q: ParsedQuery, width = 90): Snippet | undefined {
  const marks = highlight(text, q);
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

interface Doc { kind: DocKind; id: string; islandId: string; body?: string; tokens: string[]; raw: Partial<Record<Field, string>>; folded?: Partial<Record<Field, string>> }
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
    this.docs.set(key, { kind, id, islandId, body, tokens: [...seen], raw: fields });
  }

  private tokenList() { return (this.sorted ??= [...this.postings.keys()].sort()); }

  /** Every document that has all query tokens (as prefixes), best first. */
  search(q: string, opt: { islandId?: string; limit?: number } = {}): Hit[] {
    const pq = parseQuery(q);
    if (pq.literal !== undefined) return this.searchLiteral(pq, opt);
    const qs = pq.tokens;
    if (!qs.length) return [];
    const list = this.tokenList();
    let scores: Map<string, number> | null = null;
    for (const qt of qs) {
      const best = new Map<string, number>();
      let lo = 0, hi = list.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < qt) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < list.length && list[i].startsWith(qt); i++) {
        if (!tokenMatches(list[i], qt)) continue;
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
    for (const h of out) { const d = this.docs.get(keyOf(h.kind, h.id))!; if (d.body) h.snippet = snippet(d.body, pq); }
    return out;
  }

  /** Substring search over every field, folded the same way as the query. Scans folded text that is built on first use per document. */
  private searchLiteral(pq: ParsedQuery, opt: { islandId?: string; limit?: number }): Hit[] {
    const needle = foldChars(pq.literal!);
    if (!needle) return [];
    const hits: Hit[] = [];
    for (const d of this.docs.values()) {
      if (opt.islandId && d.islandId !== opt.islandId) continue;
      const fl = (d.folded ??= {});
      let score = 0;
      for (const f of FIELDS) {
        const raw = d.raw[f];
        if (!raw || WEIGHT[f] <= score) continue;
        if ((fl[f] ??= foldChars(raw)).includes(needle)) score = WEIGHT[f];
      }
      if (score) hits.push({ kind: d.kind, id: d.id, islandId: d.islandId, score });
    }
    hits.sort((a, b) => b.score - a.score);
    const out = hits.slice(0, opt.limit ?? 50);
    for (const h of out) { const d = this.docs.get(keyOf(h.kind, h.id))!; if (d.body) h.snippet = snippet(d.body, pq); }
    return out;
  }
}
