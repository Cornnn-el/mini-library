import type { Article, CaseName, Example, Level, Register, VerbInfo, VocabRow, VocabType } from '../../db/db';
import { packFor, type LanguagePack } from '../../languages/packs';
import { capFirst, type Parsed } from './parse';

/** Editable form state: plain strings everywhere so inputs stay controlled. */
export interface Draft {
  lemma: string;
  type: VocabType;
  meaning: string;
  notes: string;
  tags: string[];
  level: Level | '';
  register: Register | '';
  article: Article | '';
  plural: string;
  /** Reading of the word (kana, pinyin, romaji) on languages that have one. */
  reading: string;
  verb: VerbInfo;
  adjective: { comparative: string; superlative: string };
  preposition: { cases: CaseName[] };
  examples: { de: string; tr: string }[];
  audioFileId?: string;
  imageFileId?: string;
  suspended: boolean;
}

export const emptyVerb = (): VerbInfo => ({ auxiliary: 'haben', separable: false, irregular: false });

export const emptyDraft = (): Draft => ({
  lemma: '', type: 'other', meaning: '', notes: '', tags: [], level: '', register: '', article: '', plural: '', reading: '',
  verb: emptyVerb(), adjective: { comparative: '', superlative: '' }, preposition: { cases: [] },
  examples: [], suspended: false,
});

export function draftFromVocab(v: VocabRow): Draft {
  return {
    ...emptyDraft(),
    lemma: v.lemma, type: v.type, meaning: v.meaning, notes: v.notes, tags: [...v.tags], level: v.level ?? '', register: v.register ?? '',
    article: v.article ?? '', plural: v.plural ?? '', reading: v.reading ?? '',
    verb: { ...emptyVerb(), ...v.verb, praesens: v.verb?.praesens ? { ...v.verb.praesens } : undefined },
    adjective: { comparative: v.adjective?.comparative ?? '', superlative: v.adjective?.superlative ?? '' },
    preposition: { cases: [...(v.preposition?.cases ?? [])] },
    examples: v.examples.map((e) => ({ de: e.de, tr: e.tr ?? '' })),
    audioFileId: v.audioFileId, imageFileId: v.imageFileId, suspended: v.suspended,
  };
}

export function draftFromParsed(p: Parsed, meaning: string, asVerb: boolean): Draft {
  const d = emptyDraft();
  d.lemma = p.lemma;
  d.meaning = meaning;
  d.type = asVerb ? 'verb' : p.type;
  d.article = p.article ?? '';
  d.plural = p.plural ?? '';
  if (asVerb && p.reflexive) d.verb.reflexive = true;
  return d;
}

const t = (s?: string) => (s ?? '').trim();
/** Tags are lowercase words; ; , | are separators in CSV so they cannot be part of a tag. */
const normTags = (tags: string[]) => [...new Set(tags.map((x) => t(x.replace(/[;,|]/g, ' ')).toLowerCase()).filter(Boolean))];

function cleanVerb(v: VerbInfo): VerbInfo {
  const out: VerbInfo = { auxiliary: v.auxiliary, separable: v.separable, irregular: v.irregular };
  if (v.separable && t(v.prefix)) out.prefix = t(v.prefix);
  const pr = Object.fromEntries(Object.entries(v.praesens ?? {}).map(([k, x]) => [k, t(x)]).filter(([, x]) => x));
  if (Object.keys(pr).length) out.praesens = pr;
  if (t(v.praeteritum)) out.praeteritum = t(v.praeteritum);
  if (t(v.partizip2)) out.partizip2 = t(v.partizip2);
  if (v.reflexive) out.reflexive = true;
  if (t(v.case)) out.case = t(v.case);
  return out;
}

/**
 * Turn form state into a stored word. Only fields that belong to the type, and to the island's language pack, are kept:
 * no article, plural or verb forms outside German, no reading unless the language has one, no type/level/register on topic cards.
 */
export function vocabFromDraft(d: Draft, prev?: VocabRow, now = Date.now(), id: string = crypto.randomUUID(), islandId: string = prev?.islandId ?? '', pack: LanguagePack = packFor(null)): VocabRow {
  const type = pack.types.length ? d.type : 'other';
  const examples: Example[] = d.examples
    .map((e) => (t(e.tr) ? { de: t(e.de), tr: t(e.tr) } : { de: t(e.de) }))
    .filter((e) => e.de);
  const v: VocabRow = {
    id: prev?.id ?? id, islandId,
    lemma: type === 'noun' && pack.id === 'de' ? capFirst(t(d.lemma)) : t(d.lemma),
    type, meaning: t(d.meaning), notes: t(d.notes), tags: normTags(d.tags), examples,
    suspended: d.suspended, createdAt: prev?.createdAt ?? now, updatedAt: now,
  };
  if (d.level && pack.fields.level) v.level = d.level;
  if (d.register && pack.fields.register) v.register = d.register;
  if (pack.fields.reading && t(d.reading)) v.reading = t(d.reading);
  if (type === 'noun') {
    if (d.article && pack.fields.article) v.article = d.article;
    if (t(d.plural) && pack.fields.plural) v.plural = t(d.plural);
  }
  if (type === 'verb' && pack.fields.grammar) v.verb = cleanVerb(d.verb);
  if (type === 'adjective' && pack.fields.grammar) {
    const a: NonNullable<VocabRow['adjective']> = {};
    if (t(d.adjective.comparative)) a.comparative = t(d.adjective.comparative);
    if (t(d.adjective.superlative)) a.superlative = t(d.adjective.superlative);
    if (Object.keys(a).length) v.adjective = a;
  }
  if (type === 'preposition' && pack.fields.grammar && d.preposition.cases.length) v.preposition = { cases: [...d.preposition.cases] };
  if (d.audioFileId) v.audioFileId = d.audioFileId;
  if (d.imageFileId) v.imageFileId = d.imageFileId;
  return v;
}

export function validateDraft(d: Draft, pack: LanguagePack = packFor(null)): string[] {
  const errors: string[] = [];
  const topic = pack.id === 'topic';
  if (!t(d.lemma)) errors.push(topic ? 'Enter the front of the card.' : `Enter the ${pack.label} word.`);
  if (!t(d.meaning)) errors.push(topic ? 'Enter the back of the card.' : 'Enter a meaning.');
  return errors;
}

/** Same word = same lemma (ignoring case) and the same type; an unspecified type matches any. */
export function findDuplicates<T extends Pick<VocabRow, 'lemma' | 'type'>>(list: T[], lemma: string, type: VocabType): T[] {
  const key = lemma.trim().toLocaleLowerCase('de');
  return list.filter((v) => v.lemma.toLocaleLowerCase('de') === key && (v.type === type || v.type === 'other' || type === 'other'));
}

/** Build a stored word from a CSV row. Overwrite keeps id, dates, files, suspended and verb/adjective data. */
export function vocabFromImport(d: import('./csv').ImportVocab, prev?: VocabRow, now = Date.now(), id: string = crypto.randomUUID(), islandId: string = prev?.islandId ?? ''): VocabRow {
  const v: VocabRow = {
    ...(prev ?? {}),
    id: prev?.id ?? id, islandId,
    lemma: d.lemma, type: d.type, meaning: d.meaning, notes: d.notes, tags: d.tags, examples: d.examples,
    suspended: prev?.suspended ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now,
    level: d.level, article: d.article, plural: d.plural, register: d.register, reading: d.reading,
  };
  for (const k of ['level', 'article', 'plural', 'register', 'reading'] as const) if (v[k] === undefined) delete v[k];
  return v;
}
