import { describe, expect, it } from 'vitest';
import type { VocabRow } from '../../db/db';
import { draftFromParsed, draftFromVocab, emptyDraft, validateDraft, vocabFromDraft } from './model';
import { parseGerman } from './parse';

describe('vocabFromDraft', () => {
  it('keeps only the fields that belong to the chosen type', () => {
    const d = { ...emptyDraft(), lemma: 'gehen', meaning: 'to go', type: 'verb' as const, article: 'der' as const, plural: 'x' };
    d.verb = { auxiliary: 'sein', separable: false, irregular: true, praesens: { ich: '', du: 'gehst', er: '' }, partizip2: ' gegangen ', prefix: 'ab' };
    const v = vocabFromDraft(d, undefined, 5, 'id1');
    expect(v.article).toBeUndefined();
    expect(v.plural).toBeUndefined();
    expect(v.verb).toEqual({ auxiliary: 'sein', separable: false, irregular: true, praesens: { du: 'gehst' }, partizip2: 'gegangen' });
  });
  it('capitalizes noun lemmas, trims, lowercases and dedupes tags, drops empty examples', () => {
    const d = {
      ...emptyDraft(), type: 'noun' as const, lemma: ' tisch ', meaning: ' table ', tags: [' Home', 'home', 'Food', ''], article: 'der' as const,
      examples: [{ de: ' Der Tisch. ', tr: '' }, { de: '  ', tr: 'x' }]
    };
    const v = vocabFromDraft(d, undefined, 5, 'id1');
    expect(v).toMatchObject({ id: 'id1', lemma: 'Tisch', meaning: 'table', tags: ['home', 'food'], article: 'der', createdAt: 5, updatedAt: 5 });
    expect(v.examples).toEqual([{ de: 'Der Tisch.' }]);
  });
  it('keeps id and createdAt when editing', () => {
    const prev = { id: 'keep', createdAt: 1 } as VocabRow;
    const v = vocabFromDraft({ ...emptyDraft(), lemma: 'x', meaning: 'y' }, prev, 9);
    expect(v).toMatchObject({ id: 'keep', createdAt: 1, updatedAt: 9 });
  });
  it('keeps preposition cases and adjective forms only for their types', () => {
    const p = vocabFromDraft({ ...emptyDraft(), type: 'preposition', lemma: 'in', meaning: 'in', preposition: { cases: ['Akkusativ', 'Dativ'] } });
    expect(p.preposition).toEqual({ cases: ['Akkusativ', 'Dativ'] });
    const a = vocabFromDraft({ ...emptyDraft(), type: 'adjective', lemma: 'gut', meaning: 'good', adjective: { comparative: 'besser', superlative: '' } });
    expect(a.adjective).toEqual({ comparative: 'besser' });
  });
});

describe('draft round trip', () => {
  it('draftFromVocab then vocabFromDraft keeps the data', () => {
    const v = vocabFromDraft({ ...emptyDraft(), type: 'noun', lemma: 'Tisch', meaning: 'table', article: 'der', plural: 'Tische', level: 'A1' }, undefined, 1, 'a');
    expect(vocabFromDraft(draftFromVocab(v), v, 1)).toEqual(v);
  });
  it('draftFromParsed prefills a verb when the suggestion was accepted', () => {
    const d = draftFromParsed(parseGerman('sich waschen')!, 'to wash oneself', true);
    expect(d).toMatchObject({ lemma: 'waschen', type: 'verb', meaning: 'to wash oneself' });
    expect(d.verb.reflexive).toBe(true);
  });
});

describe('validateDraft', () => {
  it('requires a German word and a meaning', () => {
    expect(validateDraft(emptyDraft())).toEqual(['Enter the German word.', 'Enter a meaning.']);
    expect(validateDraft({ ...emptyDraft(), lemma: 'a', meaning: 'b' })).toEqual([]);
  });
});

import { vocabFromImport } from './model';
describe('vocabFromImport', () => {
  const data = { lemma: 'Tisch', type: 'noun' as const, article: 'der' as const, meaning: 'table', tags: ['home'], examples: [{ de: 'Der Tisch ist groß.' }], notes: '' };
  it('creates a new word with timestamps and id', () => {
    const v = vocabFromImport(data, undefined, 5, 'n1');
    expect(v).toMatchObject({ id: 'n1', lemma: 'Tisch', article: 'der', createdAt: 5, updatedAt: 5, suspended: false });
  });
  it('overwrite keeps id, createdAt, files and verb data but replaces csv fields', () => {
    const prev = { id: 'old', islandId: 'i', createdAt: 1, updatedAt: 1, suspended: true, audioFileId: 'a', lemma: 'tisch', type: 'noun' as const, meaning: 'x', notes: 'keep?', tags: [], examples: [], plural: 'Tische' };
    const v = vocabFromImport(data, prev, 9);
    expect(v).toMatchObject({ id: 'old', createdAt: 1, updatedAt: 9, suspended: true, audioFileId: 'a', meaning: 'table', lemma: 'Tisch' });
    expect(v.plural).toBeUndefined();
  });
});

describe('register', () => {
  const base = { id: '1', islandId: 'i', lemma: 'Guten Tag', type: 'phrase' as const, meaning: 'hello', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1 };
  it('is optional: a draft without register stores none', () => {
    expect(vocabFromDraft({ ...emptyDraft(), lemma: 'Hallo', meaning: 'hi' }).register).toBeUndefined();
  });
  it('round-trips through the draft', () => {
    const d = draftFromVocab({ ...base, register: 'formal' });
    expect(d.register).toBe('formal');
    expect(vocabFromDraft(d, { ...base, register: 'formal' }).register).toBe('formal');
  });
  it('clearing it removes the field', () => {
    const d = { ...draftFromVocab({ ...base, register: 'formal' }), register: '' as const };
    expect('register' in vocabFromDraft(d, base)).toBe(false);
  });
});
