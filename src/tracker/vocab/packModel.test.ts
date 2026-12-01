import { describe, expect, it } from 'vitest';
import { packFor } from '../../languages/packs';
import { parseCsv, previewImport, vocabToCsv } from './csv';
import { emptyDraft, validateDraft, vocabFromDraft } from './model';
import { plainParse } from './parse';

const ja = packFor({ kind: 'language', languageCode: 'ja' });
const es = packFor({ kind: 'language', languageCode: 'es' });
const topic = packFor({ kind: 'topic' });

describe('plainParse', () => {
  it('keeps the text as typed: no article, no capital, no verb hint', () => {
    expect(plainParse('  la   mesa ')).toEqual({ lemma: 'la mesa', type: 'other', suggestVerb: false });
    expect(plainParse('   ')).toBeNull();
  });
});

describe('vocabFromDraft with a pack', () => {
  const d = { ...emptyDraft(), lemma: 'mesa', meaning: 'table', type: 'noun' as const, article: 'der' as const, plural: 'mesas', reading: ' メサ ' };
  it('drops German-only fields and keeps lowercase on other languages', () => {
    const v = vocabFromDraft(d, undefined, 1, 'x', 'isl', es);
    expect(v.lemma).toBe('mesa');
    expect(v.article).toBeUndefined();
    expect(v.plural).toBeUndefined();
    expect(v.islandId).toBe('isl');
  });
  it('keeps reading only where the pack has it', () => {
    expect(vocabFromDraft(d, undefined, 1, 'x', 'i', ja).reading).toBe('メサ');
    expect(vocabFromDraft(d, undefined, 1, 'x', 'i', topic).reading).toBeUndefined();
  });
  it('topic cards have no type, level or register', () => {
    const v = vocabFromDraft({ ...d, level: 'A1', register: 'formal' }, undefined, 1, 'x', 'i', topic);
    expect(v).toMatchObject({ type: 'other' });
    expect(v.level).toBeUndefined();
    expect(v.register).toBeUndefined();
  });
  it('German still capitalises nouns and keeps the article', () => {
    const v = vocabFromDraft({ ...d, lemma: 'tisch' }, undefined, 1, 'x', 'i');
    expect(v).toMatchObject({ lemma: 'Tisch', article: 'der', plural: 'mesas' });
  });
});

describe('validateDraft with a pack', () => {
  it('names the field after the pack', () => {
    expect(validateDraft(emptyDraft(), ja)).toEqual(['Enter the Japanese word.', 'Enter a meaning.']);
    expect(validateDraft(emptyDraft(), topic)).toEqual(['Enter the front of the card.', 'Enter the back of the card.']);
  });
});

describe('csv with a pack', () => {
  it('imports a Japanese row with reading, ignores the article column, keeps case', () => {
    const t = parseCsv('lemma,type,article,meaning,reading\nたべる,verb,der,to eat,taberu');
    const { rows } = previewImport(t, [], ja);
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].data).toMatchObject({ lemma: 'たべる', type: 'verb', meaning: 'to eat', reading: 'taberu' });
    expect(rows[0].data?.article).toBeUndefined();
  });
  it('error text uses the language name', () => {
    expect(previewImport(parseCsv('lemma,meaning\n,x'), [], ja).rows[0].errors).toEqual(['Missing Japanese word']);
    expect(previewImport(parseCsv('lemma,meaning\n,x'), [], topic).rows[0].errors).toEqual(['Missing front of the card']);
  });
  it('topic islands accept front/back headers', () => {
    const { rows, fatal } = previewImport(parseCsv('front,back,tags\nATP,energy,bio'), [], topic);
    expect(fatal).toBeNull();
    expect(rows[0].data).toMatchObject({ lemma: 'ATP', meaning: 'energy', type: 'other', tags: ['bio'] });
  });
  it('export has no article column outside German and adds reading where it exists', () => {
    const v = { id: '1', islandId: 'i', lemma: 'たべる', type: 'verb' as const, meaning: 'to eat', reading: 'taberu', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1 };
    const csv = vocabToCsv([v], ja).replace('﻿', '').split('\r\n');
    expect(csv[0]).toBe('lemma,type,meaning,reading,level,tags,example_de,example_tr,notes,register');
    expect(csv[1].startsWith('たべる,verb,to eat,taberu')).toBe(true);
  });
});
