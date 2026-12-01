import { describe, expect, it } from 'vitest';
import type { VocabRow } from '../../db/db';
import { DEFAULT_FILTERS, filterVocab, fold, sortVocab } from './search';

const mk = (o: Partial<VocabRow> & { lemma: string }): VocabRow => ({
  islandId: 'i',
  id: o.lemma, type: 'other', meaning: '', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, ...o,
});
const items = [
  mk({ lemma: 'Tisch', type: 'noun', article: 'der', meaning: 'table / meja', level: 'A1', tags: ['home'], createdAt: 3 }),
  mk({ lemma: 'über', type: 'preposition', meaning: 'over', level: 'A2', createdAt: 2 }),
  mk({ lemma: 'Äpfel', type: 'noun', article: 'die', meaning: 'apples', createdAt: 1, tags: ['food', 'home'] }),
  mk({ lemma: 'gehen', type: 'verb', meaning: 'to go', level: 'A1', suspended: true, createdAt: 4 }),
];
const status = { Tisch: 'new', über: 'review', Äpfel: 'learning', gehen: 'suspended' } as const;
const run = (f: Partial<typeof DEFAULT_FILTERS>) => filterVocab(items, status, { ...DEFAULT_FILTERS, ...f }).map((v) => v.lemma);

describe('fold', () => {
  it('lowercases and removes umlauts so a keyboard without them still finds words', () => {
    expect(fold('Über')).toBe('uber');
    expect(fold('Straße')).toBe('strasse');
    expect(fold('Äpfel')).toBe('apfel');
  });
});

describe('filterVocab', () => {
  it('finds words without typing umlauts', () => {
    expect(run({ q: 'uber' })).toEqual(['über']);
    expect(run({ q: 'apfel' })).toEqual(['Äpfel']);
  });
  it('searches meaning, tags and article + lemma', () => {
    expect(run({ q: 'meja' })).toEqual(['Tisch']);
    expect(run({ q: 'food' })).toEqual(['Äpfel']);
    expect(run({ q: 'der tisch' })).toEqual(['Tisch']);
  });
  it('filters by type, level, article, tag and status together', () => {
    expect(run({ type: 'noun' })).toEqual(['Tisch', 'Äpfel']);
    expect(run({ level: 'A1' })).toEqual(['Tisch', 'gehen']);
    expect(run({ level: 'none' })).toEqual(['Äpfel']);
    expect(run({ article: 'die' })).toEqual(['Äpfel']);
    expect(run({ tag: 'home' })).toEqual(['Tisch', 'Äpfel']);
    expect(run({ status: 'suspended' })).toEqual(['gehen']);
    expect(run({ type: 'noun', tag: 'home', level: 'A1' })).toEqual(['Tisch']);
  });
});

describe('sortVocab', () => {
  it('newest first', () => expect(sortVocab(items, 'newest').map((v) => v.lemma)).toEqual(['gehen', 'Tisch', 'über', 'Äpfel']));
  it('alphabetical ignores umlauts and case', () => expect(sortVocab(items, 'az').map((v) => v.lemma)).toEqual(['Äpfel', 'gehen', 'Tisch', 'über']));
  it('by level, unset last, then alphabetical', () => expect(sortVocab(items, 'level').map((v) => v.lemma)).toEqual(['gehen', 'Tisch', 'über', 'Äpfel']));
  it('does not mutate its input', () => {
    const copy = [...items];
    sortVocab(items, 'az');
    expect(items).toEqual(copy);
  });
});
