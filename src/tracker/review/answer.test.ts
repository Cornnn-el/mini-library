import { describe, expect, it } from 'vitest';
import type { CardRow, VocabRow } from '../../db/db';
import { acceptableAnswers, cardSpec, checkAnswer, parseCloze } from './answer';

const vocab = (o: Partial<VocabRow> = {}): VocabRow => ({
  islandId: 'i',
  id: 'v', lemma: 'Tisch', type: 'noun', article: 'der', meaning: 'table', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, ...o,
});
const card = (kind: CardRow['kind'], clozeIndex?: number): CardRow => ({ id: 'c', islandId: 'i', vocabId: 'v', key: kind, kind, clozeIndex, state: 'new', due: 0, suspended: false, createdAt: 1 });

describe('checkAnswer', () => {
  it('exact match is ok and exact', () => {
    expect(checkAnswer('Mädchen', ['Mädchen'], true)).toMatchObject({ ok: true, exact: true });
  });
  it('lenient: ae/oe/ue/ss stand in for umlauts and ß, case ignored, with a correction', () => {
    const r = checkAnswer('maedchen', ['Mädchen'], true);
    expect(r).toMatchObject({ ok: true, exact: false, correction: 'Mädchen' });
    expect(checkAnswer('strasse', ['Straße'], true).ok).toBe(true);
  });
  it('lenient does not accept a plain a for ä', () => {
    expect(checkAnswer('madchen', ['Mädchen'], true).ok).toBe(false);
  });
  it('strict: needs the real letters and the same case', () => {
    expect(checkAnswer('Maedchen', ['Mädchen'], false).ok).toBe(false);
    expect(checkAnswer('mädchen', ['Mädchen'], false).ok).toBe(false);
    expect(checkAnswer('Mädchen', ['Mädchen'], false).ok).toBe(true);
  });
  it('trims and collapses spaces; picks the best of several accepted answers', () => {
    expect(checkAnswer('  der   Tisch ', ['der Tisch', 'Tisch'], false).ok).toBe(true);
    expect(checkAnswer('Tisch', ['der Tisch', 'Tisch'], false)).toMatchObject({ ok: true, exact: true });
  });
  it('empty or wrong is not ok', () => {
    expect(checkAnswer('', ['Tisch'], true).ok).toBe(false);
    expect(checkAnswer('Stuhl', ['Tisch'], true).ok).toBe(false);
  });
});

describe('acceptableAnswers', () => {
  it('nouns: with or without the article', () => {
    expect(acceptableAnswers(vocab())).toEqual(['der Tisch', 'Tisch']);
  });
  it('reflexive verbs also accept sich', () => {
    expect(acceptableAnswers(vocab({ lemma: 'freuen', type: 'verb', article: undefined, verb: { auxiliary: 'haben', separable: false, irregular: false, reflexive: true } }))).toEqual(['freuen', 'sich freuen']);
  });
  it('others: just the lemma', () => {
    expect(acceptableAnswers(vocab({ lemma: 'schnell', type: 'adjective', article: undefined }))).toEqual(['schnell']);
  });
});

describe('parseCloze', () => {
  it('splits text and blanks, with alternatives', () => {
    const c = parseCloze('Ich {{gehe|laufe}} nach {{Hause}}.');
    expect(c.parts).toEqual([{ text: 'Ich ' }, { blank: ['gehe', 'laufe'] }, { text: ' nach ' }, { blank: ['Hause'] }, { text: '.' }]);
    expect(c.blanks).toEqual([['gehe', 'laufe'], ['Hause']]);
  });
  it('text without markers has no blanks', () => {
    expect(parseCloze('Hallo.').blanks).toEqual([]);
  });
});

describe('cardSpec', () => {
  it('recognition is self-rated', () => expect(cardSpec(card('recognition'), vocab()).mode).toBe('flip'));
  it('production is typed', () => expect(cardSpec(card('production'), vocab())).toMatchObject({ mode: 'type', accept: ['der Tisch', 'Tisch'] }));
  it('article asks for der/die/das', () => expect(cardSpec(card('article'), vocab())).toMatchObject({ mode: 'article', answer: 'der' }));
  it('cloze reads the example by index', () => {
    const v = vocab({ examples: [{ de: 'x' }, { de: 'Ich {{gehe}} heim.', tr: 'I go home.' }] });
    expect(cardSpec(card('cloze', 1), v)).toMatchObject({ mode: 'cloze', blanks: [['gehe']], tr: 'I go home.' });
  });
  it('falls back to self-rating when the data no longer fits', () => {
    expect(cardSpec(card('cloze', 5), vocab()).mode).toBe('flip');
    expect(cardSpec(card('article'), vocab({ article: undefined })).mode).toBe('flip');
  });
});
