import type { CardKind, IslandRow, VocabType } from '../db/db';

/**
 * A language pack says what a study space can do: which vocabulary fields exist, which card kinds,
 * which typing helpers show, which voice reads it. The vocab, review and progress code reads these
 * instead of assuming German.
 */
export interface LanguagePack {
  id: 'de' | 'generic' | 'topic';
  code: string;
  /** "German", "Japanese", "Topic" */
  label: string;
  /** BCP-47 tag for speech, or null when the pack has no speech. */
  tts: string | null;
  tabLabel: 'Vocab' | 'Cards';
  /** Name of the main field: "German", "Japanese", "Front". */
  termLabel: string;
  meaningLabel: string;
  termPlaceholder: string;
  meaningPlaceholder: string;
  /** Word types offered. Empty = the pack has no type field. */
  types: VocabType[];
  fields: { article: boolean; plural: boolean; grammar: boolean; register: boolean; level: boolean; reading: boolean };
  cardKinds: CardKind[];
  /** Whether the "production" card is typed (languages) or just flipped (topic "reverse" cards). */
  typedProduction: boolean;
  helpers: { kind: 'umlaut' } | { kind: 'accents'; chars: string[] } | { kind: 'none' };
  /** Label for the helper button row. */
  helperLabel: string;
  /** Quick-add understands "der Tisch" and "sich freuen". */
  smartParse: boolean;
  quickReference: boolean;
  /** How lenient typed-answer matching works: German umlaut spellings, accent folding, or case only. */
  compare: 'de' | 'fold' | 'case';
  /** Word shown in the empty list and the review explanation. */
  wordNoun: string;
}

export interface LanguageChoice { code: string; label: string; tts: string | null; accents?: string[]; example: [string, string] }

/** Languages a new island can use. German first. */
export const LANGUAGE_CHOICES: LanguageChoice[] = [
  { code: 'de', label: 'German', tts: 'de-DE', example: ['der Tisch', 'table'] },
  { code: 'ja', label: 'Japanese', tts: 'ja-JP', example: ['食べる', 'to eat'] },
  { code: 'es', label: 'Spanish', tts: 'es-ES', accents: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'], example: ['la mesa', 'table'] },
  { code: 'fr', label: 'French', tts: 'fr-FR', accents: ['à', 'â', 'ç', 'é', 'è', 'ê', 'ë', 'î', 'ï', 'ô', 'ù', 'û', 'œ'], example: ['la table', 'table'] },
  { code: 'it', label: 'Italian', tts: 'it-IT', accents: ['à', 'è', 'é', 'ì', 'ò', 'ù'], example: ['il tavolo', 'table'] },
  { code: 'nl', label: 'Dutch', tts: 'nl-NL', example: ['de tafel', 'table'] },
  { code: 'pt', label: 'Portuguese', tts: 'pt-PT', accents: ['á', 'à', 'â', 'ã', 'ç', 'é', 'ê', 'í', 'ó', 'ô', 'õ', 'ú'], example: ['a mesa', 'table'] },
  { code: 'ko', label: 'Korean', tts: 'ko-KR', example: ['먹다', 'to eat'] },
  { code: 'zh', label: 'Chinese', tts: 'zh-CN', example: ['你好', 'hello'] },
  { code: 'en', label: 'English', tts: 'en-US', example: ['table', 'meja'] },
];

const ALL_TYPES: VocabType[] = ['noun', 'verb', 'adjective', 'adverb', 'preposition', 'pronoun', 'conjunction', 'phrase', 'other'];

const GERMAN: LanguagePack = {
  id: 'de', code: 'de', label: 'German', tts: 'de-DE', tabLabel: 'Vocab', termLabel: 'German', meaningLabel: 'Meaning',
  termPlaceholder: 'e.g. der Tisch, gehen', meaningPlaceholder: 'e.g. table',
  types: ALL_TYPES,
  fields: { article: true, plural: true, grammar: true, register: true, level: true, reading: false },
  cardKinds: ['recognition', 'production', 'article', 'cloze'], typedProduction: true,
  helpers: { kind: 'umlaut' }, helperLabel: 'Special German letters',
  smartParse: true, quickReference: true, compare: 'de', wordNoun: 'German word',
};

const TOPIC: LanguagePack = {
  id: 'topic', code: '', label: 'Topic', tts: null, tabLabel: 'Cards', termLabel: 'Front', meaningLabel: 'Back',
  termPlaceholder: 'e.g. Mitochondria', meaningPlaceholder: 'e.g. Produces most of the cell\'s ATP',
  types: [],
  fields: { article: false, plural: false, grammar: false, register: false, level: false, reading: false },
  cardKinds: ['recognition', 'production', 'cloze'], typedProduction: false,
  helpers: { kind: 'none' }, helperLabel: '',
  smartParse: false, quickReference: false, compare: 'case', wordNoun: 'card',
};

function generic(code: string): LanguagePack {
  const c = LANGUAGE_CHOICES.find((l) => l.code === code);
  const label = c?.label ?? code.toUpperCase();
  return {
    id: 'generic', code, label, tts: c?.tts ?? null, tabLabel: 'Vocab', termLabel: label, meaningLabel: 'Meaning',
    termPlaceholder: `e.g. ${c?.example[0] ?? 'a word'}`, meaningPlaceholder: `e.g. ${c?.example[1] ?? 'its meaning'}`,
    types: ALL_TYPES,
    fields: { article: false, plural: false, grammar: false, register: true, level: true, reading: true },
    cardKinds: ['recognition', 'production', 'cloze'], typedProduction: true,
    helpers: c?.accents ? { kind: 'accents', chars: c.accents } : { kind: 'none' },
    helperLabel: `Special ${label} letters`,
    smartParse: false, quickReference: false, compare: 'fold', wordNoun: `${label} word`,
  };
}

const cache = new Map<string, LanguagePack>();

/** The pack for an island. No island yet (still loading) means German, like before islands existed. */
export function packFor(island: Pick<IslandRow, 'kind' | 'languageCode'> | null | undefined): LanguagePack {
  if (!island) return GERMAN;
  if (island.kind === 'topic') return TOPIC;
  const code = island.languageCode ?? 'de';
  if (code === 'de') return GERMAN;
  let p = cache.get(code);
  if (!p) { p = generic(code); cache.set(code, p); }
  return p;
}
