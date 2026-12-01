import type { CardKind, CardRow, CardState, VocabRow } from '../../db/db';
import { packFor, type LanguagePack } from '../../languages/packs';

export type WordStatus = 'new' | 'learning' | 'review' | 'suspended';
export interface DesiredCard { key: string; kind: CardKind; clozeIndex?: number }

/** A cloze sentence marks the hidden word like {{gehe}}. */
export const hasCloze = (text: string) => /\{\{[^{}]+\}\}/.test(text);

/** Which cards a word should have in this study space. Cloze cards are keyed by the example's position. */
export function desiredCards(v: VocabRow, pack: LanguagePack = packFor(null)): DesiredCard[] {
  const out: DesiredCard[] = [
    { key: 'recognition', kind: 'recognition' },
    { key: 'production', kind: 'production' },
  ];
  if (v.type === 'noun' && v.article) out.push({ key: 'article', kind: 'article' });
  v.examples.forEach((e, i) => {
    if (hasCloze(e.de)) out.push({ key: `cloze:${i}`, kind: 'cloze', clozeIndex: i });
  });
  return out.filter((c) => pack.cardKinds.includes(c.kind));
}

/** Diff existing cards against the desired set: keeps untouched cards (and their schedule). */
export function planCardSync(existing: CardRow[], desired: DesiredCard[]) {
  const have = new Set(existing.map((c) => c.key));
  const want = new Set(desired.map((c) => c.key));
  return {
    add: desired.filter((c) => !have.has(c.key)),
    removeIds: existing.filter((c) => !want.has(c.key)).map((c) => c.id),
  };
}

export function deriveStatus(suspended: boolean, states: CardState[]): WordStatus {
  if (suspended) return 'suspended';
  if (states.some((s) => s === 'learning' || s === 'relearning')) return 'learning';
  if (states.some((s) => s === 'review')) return 'review';
  return 'new';
}
