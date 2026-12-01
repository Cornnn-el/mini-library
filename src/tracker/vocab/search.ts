import type { Article, Level, VocabRow, VocabType } from '../../db/db';
import { LEVELS } from '../shared/constants';
import type { WordStatus } from './cards';

export interface Filters {
  q: string;
  type: VocabType | '';
  level: Level | 'none' | '';
  article: Article | '';
  tag: string;
  status: WordStatus | '';
  sort: 'newest' | 'az' | 'level';
}
export const DEFAULT_FILTERS: Filters = { q: '', type: '', level: '', article: '', tag: '', status: '', sort: 'newest' };

/** Lowercase and drop umlauts/accents (ß -> ss) so words can be found without German letters. */
export const fold = (s: string) =>
  s.toLocaleLowerCase('de').replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '');

const haystacks = new WeakMap<VocabRow, string>();
function haystack(v: VocabRow) {
  let h = haystacks.get(v);
  if (h === undefined) {
    h = fold([v.article ?? '', v.lemma, v.reading ?? '', v.plural ?? '', v.meaning, v.notes, v.tags.join(' '), v.examples.map((e) => e.de + ' ' + (e.tr ?? '')).join(' ')].join(' '));
    haystacks.set(v, h);
  }
  return h;
}

export function filterVocab(items: VocabRow[], statuses: Record<string, WordStatus>, f: Filters): VocabRow[] {
  const tokens = fold(f.q).split(/\s+/).filter(Boolean);
  return items.filter((v) => {
    if (f.type && v.type !== f.type) return false;
    if (f.level === 'none' ? v.level : f.level && v.level !== f.level) return false;
    if (f.article && v.article !== f.article) return false;
    if (f.tag && !v.tags.includes(f.tag)) return false;
    if (f.status && (statuses[v.id] ?? 'new') !== f.status) return false;
    if (tokens.length) {
      const h = haystack(v);
      if (!tokens.every((t) => h.includes(t))) return false;
    }
    return true;
  });
}

const byName = (a: VocabRow, b: VocabRow) => fold(a.lemma).localeCompare(fold(b.lemma), 'en');
const levelRank = (v: VocabRow) => (v.level ? LEVELS.indexOf(v.level) : 99);

export function sortVocab(items: VocabRow[], sort: Filters['sort']): VocabRow[] {
  const copy = [...items];
  if (sort === 'az') return copy.sort(byName);
  if (sort === 'level') return copy.sort((a, b) => levelRank(a) - levelRank(b) || byName(a, b));
  return copy.sort((a, b) => b.createdAt - a.createdAt);
}
