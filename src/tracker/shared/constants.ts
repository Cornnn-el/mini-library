import type { Article, CaseName, Level, Register, VocabType } from '../../db/db';

export const VOCAB_TYPES: { id: VocabType; label: string }[] = [
  { id: 'noun', label: 'Noun' },
  { id: 'verb', label: 'Verb' },
  { id: 'adjective', label: 'Adjective' },
  { id: 'adverb', label: 'Adverb' },
  { id: 'preposition', label: 'Preposition' },
  { id: 'pronoun', label: 'Pronoun' },
  { id: 'conjunction', label: 'Conjunction' },
  { id: 'phrase', label: 'Phrase' },
  { id: 'other', label: 'Other' },
];
export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const ARTICLES: Article[] = ['der', 'die', 'das'];
export const CASES: CaseName[] = ['Akkusativ', 'Dativ', 'Genitiv', 'Wechsel'];
export const typeLabel = (t: VocabType) => VOCAB_TYPES.find((x) => x.id === t)?.label ?? t;
export const REGISTERS: { id: Register; label: string }[] = [
  { id: 'formal', label: 'Formal' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'informal', label: 'Informal' },
];
