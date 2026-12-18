import type { Article, CardState, Level, VocabType } from '../../db/db';
import { ARTICLES, LEVELS, VOCAB_TYPES } from '../shared/constants';

/** Review cards whose stability is at least this many days count as mature. */
export const MATURE_DAYS = 21;
export const TOP_TAGS = 10;
export type WordGroup = 'article' | 'plain' | 'topic'; // language with articles, language without, topic island
export type StatusId = 'new' | 'learning' | 'young' | 'mature' | 'suspended';

/** The few fields the charts need from a word and a card: the loader projects rows to these so nothing heavy is kept in memory. */
export interface WordLite { id: string; islandId: string; createdAt: number; type: VocabType; level?: Level; article?: Article; tags: string[]; suspended: boolean; group: WordGroup }
export interface CardLite { vocabId: string; islandId: string; state: CardState; due: number; suspended: boolean; stability?: number }
export interface Slice { id: string; label: string; count: number; pct: number }
export interface Dist { id: 'status' | 'type' | 'level' | 'article' | 'tags'; title: string; total: number; slices: Slice[] }

export const STATUS_ORDER: { id: StatusId; label: string }[] = [
  { id: 'new', label: 'New' }, { id: 'learning', label: 'Learning' }, { id: 'young', label: `Young (under ${MATURE_DAYS} days)` },
  { id: 'mature', label: `Mature (${MATURE_DAYS}+ days)` }, { id: 'suspended', label: 'Suspended' },
];

/** One status per word: suspended, else learning if any card is in learning, else review (young or mature by its weakest card), else new. */
export function wordStatuses(words: WordLite[], cards: CardLite[]): Map<string, StatusId> {
  const per = new Map<string, { learning: boolean; review: boolean; minStab: number }>();
  for (const c of cards) {
    const e = per.get(c.vocabId) ?? { learning: false, review: false, minStab: Infinity };
    if (c.state === 'learning' || c.state === 'relearning') e.learning = true;
    else if (c.state === 'review') { e.review = true; e.minStab = Math.min(e.minStab, c.stability ?? 0); }
    per.set(c.vocabId, e);
  }
  const out = new Map<string, StatusId>();
  for (const w of words) {
    const e = per.get(w.id);
    out.set(w.id, w.suspended ? 'suspended' : e?.learning ? 'learning' : e?.review ? (e.minStab >= MATURE_DAYS ? 'mature' : 'young') : 'new');
  }
  return out;
}

function slices(counts: Map<string, number>, order: { id: string; label: string }[]): Slice[] {
  const total = [...counts.values()].reduce((s, n) => s + n, 0);
  return order.filter((o) => counts.get(o.id)).map((o) => ({ id: o.id, label: o.label, count: counts.get(o.id)!, pct: (counts.get(o.id)! / total) * 100 }));
}
const tally = <T,>(items: T[], key: (x: T) => string) => { const m = new Map<string, number>(); for (const x of items) { const k = key(x); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
const dist = (id: Dist['id'], title: string, counts: Map<string, number>, order: { id: string; label: string }[]): Dist[] => {
  const s = slices(counts, order);
  return s.length ? [{ id, title, total: s.reduce((t, x) => t + x.count, 0), slices: s }] : [];
};

/**
 * The distribution bars that apply to these words: status for all of them; type and level for language words;
 * article for languages that have articles; the most used tags for topic words.
 */
export function distributions(words: WordLite[], status: Map<string, StatusId>): Dist[] {
  const lang = words.filter((w) => w.group !== 'topic'), topic = words.filter((w) => w.group === 'topic'), art = words.filter((w) => w.group === 'article');
  const tags = new Map<string, number>();
  for (const w of topic) for (const t of new Set(w.tags)) tags.set(t, (tags.get(t) ?? 0) + 1);
  const top = [...tags].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, TOP_TAGS);
  return [
    ...dist('status', 'By status', tally(words, (w) => status.get(w.id) ?? 'new'), STATUS_ORDER),
    ...dist('type', 'By word type', tally(lang, (w) => w.type), VOCAB_TYPES),
    ...dist('level', 'By level', tally(lang, (w) => w.level ?? 'none'), [...LEVELS.map((l) => ({ id: l, label: l })), { id: 'none', label: 'Not set' }]),
    ...dist('article', 'By article', tally(art, (w) => (w.type === 'noun' && w.article) || 'none'), [...ARTICLES.map((a) => ({ id: a, label: a })), { id: 'none', label: 'No article' }]),
    ...dist('tags', 'Most used tags', new Map(top), top.map(([t]) => ({ id: t, label: t }))),
  ];
}
