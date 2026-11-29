import { describe, expect, it } from 'vitest';
import { capFirst, parseGerman } from './parse';

describe('parseGerman', () => {
  it('reads der/die/das as noun + article and capitalizes the lemma', () => {
    expect(parseGerman('der tisch')).toMatchObject({ lemma: 'Tisch', type: 'noun', article: 'der' });
    expect(parseGerman('Die Lampe')).toMatchObject({ lemma: 'Lampe', type: 'noun', article: 'die' });
    expect(parseGerman('  das   Haus ')).toMatchObject({ lemma: 'Haus', type: 'noun', article: 'das' });
  });
  it('reads a plural after a comma', () => {
    expect(parseGerman('der Tisch, die Tische')).toMatchObject({ lemma: 'Tisch', plural: 'Tische' });
    expect(parseGerman('die Lampe, Lampen')).toMatchObject({ lemma: 'Lampe', plural: 'Lampen' });
  });
  it('suggests (never forces) a verb for a lowercase -en word', () => {
    expect(parseGerman('gehen')).toMatchObject({ lemma: 'gehen', type: 'other', suggestVerb: true });
    expect(parseGerman('Haus')).toMatchObject({ suggestVerb: false });
    expect(parseGerman('ich gehe')).toMatchObject({ suggestVerb: false });
    expect(parseGerman('en')).toMatchObject({ suggestVerb: false });
  });
  it('handles reflexive verbs', () => {
    expect(parseGerman('sich waschen')).toMatchObject({ lemma: 'waschen', reflexive: true, suggestVerb: true });
  });
  it('returns null for empty input', () => {
    expect(parseGerman('   ')).toBeNull();
  });
  it('does not treat a bare article as a noun', () => {
    expect(parseGerman('der')).toMatchObject({ lemma: 'der', type: 'other' });
  });
});

describe('capFirst', () => {
  it('capitalizes only the first letter, including umlauts', () => {
    expect(capFirst('äpfel')).toBe('Äpfel');
    expect(capFirst('')).toBe('');
  });
});
