import { describe, expect, it } from 'vitest';
import { LANGUAGE_CHOICES, packFor } from './packs';

const lang = (code?: string) => ({ kind: 'language' as const, languageCode: code });

describe('packFor', () => {
  it('German keeps today\'s behavior', () => {
    const p = packFor(lang('de'));
    expect(p.id).toBe('de');
    expect(p.tts).toBe('de-DE');
    expect(p.tabLabel).toBe('Vocab');
    expect(p.fields).toMatchObject({ article: true, plural: true, grammar: true, register: true, level: true, reading: false });
    expect(p.cardKinds).toEqual(['recognition', 'production', 'article', 'cloze']);
    expect(p.helpers.kind).toBe('umlaut');
    expect(p.quickReference).toBe(true);
    expect(p.smartParse).toBe(true);
    expect(p.compare).toBe('de');
    expect(p.types).toContain('preposition');
  });

  it('a missing island (still loading) behaves like German', () => {
    expect(packFor(null).id).toBe('de');
    expect(packFor(undefined).id).toBe('de');
  });

  it('other languages: no articles or cases, a reading field, three card kinds, no German extras', () => {
    const p = packFor(lang('ja'));
    expect(p.id).toBe('generic');
    expect(p.label).toBe('Japanese');
    expect(p.termLabel).toBe('Japanese');
    expect(p.tts).toBe('ja-JP');
    expect(p.fields).toMatchObject({ article: false, plural: false, grammar: false, reading: true, level: true, register: true });
    expect(p.cardKinds).toEqual(['recognition', 'production', 'cloze']);
    expect(p.helpers.kind).toBe('none');
    expect(p.quickReference).toBe(false);
    expect(p.smartParse).toBe(false);
    expect(p.compare).toBe('fold');
    expect(p.typedProduction).toBe(true);
  });

  it.each([['es', 'ñ', 'es-ES'], ['fr', 'ç', 'fr-FR'], ['it', 'ì', 'it-IT'], ['pt', 'ã', 'pt-PT']])('%s gets an accent row with %s and tag %s', (code, ch, tag) => {
    const p = packFor(lang(code));
    expect(p.helpers.kind).toBe('accents');
    if (p.helpers.kind === 'accents') expect(p.helpers.chars).toContain(ch);
    expect(p.tts).toBe(tag);
  });

  it.each([['nl', 'nl-NL'], ['ko', 'ko-KR'], ['zh', 'zh-CN'], ['en', 'en-US']])('%s has no accent row and tts %s', (code, tag) => {
    const p = packFor(lang(code));
    expect(p.helpers.kind).toBe('none');
    expect(p.tts).toBe(tag);
  });

  it('an unknown language code still works, silently (no tts)', () => {
    const p = packFor(lang('xx'));
    expect(p.id).toBe('generic');
    expect(p.tts).toBeNull();
    expect(p.label).toBe('XX');
  });

  it('topic islands: Cards tab, Front/Back, no type fields, no speech', () => {
    const p = packFor({ kind: 'topic' });
    expect(p.id).toBe('topic');
    expect(p.tabLabel).toBe('Cards');
    expect([p.termLabel, p.meaningLabel]).toEqual(['Front', 'Back']);
    expect(p.types).toEqual([]);
    expect(p.tts).toBeNull();
    expect(p.fields).toMatchObject({ article: false, plural: false, grammar: false, register: false, level: false, reading: false });
    expect(p.cardKinds).toEqual(['recognition', 'production', 'cloze']);
    expect(p.typedProduction).toBe(false);
    expect(p.helpers.kind).toBe('none');
    expect(p.quickReference).toBe(false);
  });

  it('the language list offers German first and only codes that have a name', () => {
    expect(LANGUAGE_CHOICES[0].code).toBe('de');
    expect(LANGUAGE_CHOICES.map((l) => l.code)).toEqual(expect.arrayContaining(['ja', 'es', 'fr', 'it', 'nl', 'pt', 'ko', 'zh', 'en']));
    expect(new Set(LANGUAGE_CHOICES.map((l) => l.code)).size).toBe(LANGUAGE_CHOICES.length);
  });
});
