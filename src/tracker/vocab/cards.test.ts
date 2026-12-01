import { describe, expect, it } from 'vitest';
import type { CardRow, VocabRow } from '../../db/db';
import { deriveStatus, desiredCards, hasCloze, planCardSync } from './cards';

const base: VocabRow = {
  islandId: 'i',
  id: 'v1', lemma: 'Tisch', type: 'noun', article: 'der', meaning: 'table', notes: '', tags: [], examples: [],
  suspended: false, createdAt: 1, updatedAt: 1,
};
const keys = (v: VocabRow) => desiredCards(v).map((c) => c.key);

describe('hasCloze', () => {
  it('needs a non-empty {{...}} marker', () => {
    expect(hasCloze('Ich {{gehe}} nach Hause.')).toBe(true);
    expect(hasCloze('Ich gehe nach Hause.')).toBe(false);
    expect(hasCloze('Ich {{}} nach Hause.')).toBe(false);
  });
});

describe('desiredCards', () => {
  it('makes recognition, production and article cards for a noun with article', () => {
    expect(keys(base)).toEqual(['recognition', 'production', 'article']);
  });
  it('skips the article card without an article or for non-nouns', () => {
    expect(keys({ ...base, article: undefined })).toEqual(['recognition', 'production']);
    expect(keys({ ...base, type: 'verb', article: 'der' })).toEqual(['recognition', 'production']);
  });
  it('makes one cloze card per example that has a marker, keyed by example index', () => {
    const v = { ...base, type: 'verb' as const, examples: [{ de: 'Ich gehe.' }, { de: 'Ich {{gehe}} heim.' }, { de: 'Du {{gehst}}.' }] };
    expect(desiredCards(v).filter((c) => c.kind === 'cloze')).toEqual([
      { key: 'cloze:1', kind: 'cloze', clozeIndex: 1 },
      { key: 'cloze:2', kind: 'cloze', clozeIndex: 2 },
    ]);
  });
});

describe('planCardSync', () => {
  const card = (key: string): CardRow => ({ id: 'c-' + key, islandId: 'i', vocabId: 'v1', key, kind: 'recognition', state: 'review', due: 0, suspended: false, createdAt: 0 });
  it('adds missing cards, removes stale ones, keeps the rest untouched', () => {
    const plan = planCardSync([card('recognition'), card('cloze:0')], desiredCards({ ...base, examples: [] }));
    expect(plan.add.map((c) => c.key)).toEqual(['production', 'article']);
    expect(plan.removeIds).toEqual(['c-cloze:0']);
  });
  it('is a no-op when cards already match', () => {
    const plan = planCardSync(desiredCards(base).map((c) => card(c.key)), desiredCards(base));
    expect(plan).toEqual({ add: [], removeIds: [] });
  });
});

describe('deriveStatus', () => {
  it('suspended wins', () => expect(deriveStatus(true, ['review'])).toBe('suspended'));
  it('all new cards (or none) means new', () => {
    expect(deriveStatus(false, ['new', 'new'])).toBe('new');
    expect(deriveStatus(false, [])).toBe('new');
  });
  it('any learning/relearning card means learning', () => {
    expect(deriveStatus(false, ['review', 'learning'])).toBe('learning');
    expect(deriveStatus(false, ['new', 'relearning'])).toBe('learning');
  });
  it('otherwise review', () => expect(deriveStatus(false, ['review', 'new'])).toBe('review'));
});
