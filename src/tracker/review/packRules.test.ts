import { describe, expect, it } from 'vitest';
import type { CardRow, VocabRow } from '../../db/db';
import { packFor } from '../../languages/packs';
import { desiredCards } from '../vocab/cards';
import { acceptableAnswers, cardSpec, checkAnswer } from './answer';

const de = packFor({ kind: 'language', languageCode: 'de' });
const es = packFor({ kind: 'language', languageCode: 'es' });
const topic = packFor({ kind: 'topic' });
const v = (extra: Partial<VocabRow> = {}): VocabRow => ({ id: 'v', islandId: 'i', lemma: 'Tisch', type: 'noun', meaning: 'table', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, article: 'der', ...extra });
const c = (kind: CardRow['kind'], extra: Partial<CardRow> = {}): CardRow => ({ id: 'c', islandId: 'i', vocabId: 'v', key: kind, kind, state: 'new', due: 1, suspended: false, createdAt: 1, ...extra });

describe('card kinds per pack', () => {
  const word = v({ examples: [{ de: 'Der {{Tisch}} ist groß.' }] });
  it('German: recognition, production, article (nouns with an article) and cloze', () => {
    expect(desiredCards(word, de).map((x) => x.kind)).toEqual(['recognition', 'production', 'article', 'cloze']);
  });
  it('other languages never get article cards, even if a word still carries an article', () => {
    expect(desiredCards(word, es).map((x) => x.kind)).toEqual(['recognition', 'production', 'cloze']);
  });
  it('topic: recognition, reverse and cloze', () => {
    expect(desiredCards(word, topic).map((x) => x.kind)).toEqual(['recognition', 'production', 'cloze']);
  });
  it('without a pack it still behaves like German', () => {
    expect(desiredCards(word).map((x) => x.kind)).toContain('article');
  });
});

describe('answer rules per pack', () => {
  it('German typed answers keep the article rule', () => {
    expect(acceptableAnswers(v(), de)).toEqual(['der Tisch', 'Tisch']);
  });
  it('other packs accept only the word (no article prefix)', () => {
    expect(acceptableAnswers(v(), es)).toEqual(['Tisch']);
    expect(acceptableAnswers(v({ type: 'verb', verb: { auxiliary: 'haben', separable: false, irregular: false, reflexive: true } }), es)).toEqual(['Tisch']);
  });
  it('production is typed in languages but only flipped on topic islands', () => {
    expect(cardSpec(c('production'), v(), de).mode).toBe('type');
    expect(cardSpec(c('production'), v(), es).mode).toBe('type');
    expect(cardSpec(c('production'), v(), topic).mode).toBe('flip');
  });
  it('article cards fall back to flip where the pack has none', () => {
    expect(cardSpec(c('article'), v(), de).mode).toBe('article');
    expect(cardSpec(c('article'), v(), es).mode).toBe('flip');
  });
  it('lenient modes: de = umlaut spellings, fold = accents and case, case = case only', () => {
    expect(checkAnswer('gross', ['groß'], true, 'de').ok).toBe(true);
    expect(checkAnswer('cafe', ['café'], true, 'de').ok).toBe(false);
    expect(checkAnswer('CAFE', ['café'], true, 'fold')).toEqual({ ok: true, exact: false, correction: 'café' });
    expect(checkAnswer('cafe', ['café'], false, 'fold').ok).toBe(false);
    expect(checkAnswer('Mitochondria', ['mitochondria'], true, 'case').ok).toBe(true);
    expect(checkAnswer('mitochóndria', ['mitochondria'], true, 'case').ok).toBe(false);
  });
});
