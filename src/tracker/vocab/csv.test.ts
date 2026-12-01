import { describe, expect, it } from 'vitest';
import type { VocabRow } from '../../db/db';
import { parseCsv, previewImport, vocabToCsv } from './csv';

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, commas and newlines inside cells, and a BOM', () => {
    const t = '﻿a,b\r\n"x, y","he said ""hi"""\n"line1\nline2",z\n';
    expect(parseCsv(t)).toEqual([['a', 'b'], ['x, y', 'he said "hi"'], ['line1\nline2', 'z']]);
  });
  it('detects a semicolon delimiter (common for Excel in some locales)', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('ignores blank lines', () => {
    expect(parseCsv('a,b\n\n1,2\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

const HEADER = 'lemma,type,article,plural,meaning,level,tags,example_de,example_tr,notes';
const preview = (body: string, existing: Pick<VocabRow, 'id' | 'lemma' | 'type'>[] = []) =>
  previewImport(parseCsv(HEADER + '\n' + body), existing);

describe('previewImport', () => {
  it('reads a valid noun row and capitalizes the lemma', () => {
    const { rows, fatal } = preview('tisch,noun,DER,Tische,table,a1,home;kitchen,Der Tisch ist groß.,The table is big.,note');
    expect(fatal).toBeNull();
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].data).toMatchObject({
      lemma: 'Tisch', type: 'noun', article: 'der', plural: 'Tische', meaning: 'table', level: 'A1',
      tags: ['home', 'kitchen'], notes: 'note', examples: [{ de: 'Der Tisch ist groß.', tr: 'The table is big.' }],
    });
  });
  it('infers noun from an article and defaults other types to "other"', () => {
    expect(preview(',,das,,house').rows[0].errors).toContain('Missing German word');
    expect(preview('Haus,,das,,house').rows[0].data?.type).toBe('noun');
    expect(preview('schnell,,,,fast').rows[0].data?.type).toBe('other');
  });
  it('reports row errors with a line number', () => {
    const { rows } = preview('Haus,building,das,,house,A1,,,,\nHund,noun,der,,,A9,,,,');
    expect(rows[0].errors).toEqual(['Unknown type "building"']);
    expect(rows[1].line).toBe(3);
    expect(rows[1].errors).toEqual(['Missing meaning', 'Unknown level "A9"']);
  });
  it('splits several examples on " | ", keeping translations aligned', () => {
    const { rows } = preview('gehen,verb,,,to go,,,Ich gehe. | Du gehst.,I go. | You go.,');
    expect(rows[0].data?.examples).toEqual([{ de: 'Ich gehe.', tr: 'I go.' }, { de: 'Du gehst.', tr: 'You go.' }]);
  });
  it('flags duplicates against existing words and earlier rows in the file', () => {
    const { rows } = preview('Tisch,noun,der,,table\nTisch,noun,der,,table again', [{ id: 'old', lemma: 'tisch', type: 'noun' }]);
    expect(rows[0].duplicateOf).toBe('old');
    expect(rows[1].duplicateOf).toBe('file');
  });
  it('fails clearly when required columns are missing', () => {
    const { fatal } = previewImport(parseCsv('word,translation\nHaus,house'), []);
    expect(fatal).toMatch(/lemma/);
  });
});

describe('vocabToCsv', () => {
  it('round-trips through the importer', () => {
    const v: VocabRow = {
      islandId: 'i',
      id: '1', lemma: 'Tisch', type: 'noun', article: 'der', plural: 'Tische', meaning: 'table, "meja"', notes: 'a\nb', tags: ['home', 'a;b'],
      level: 'A1', examples: [{ de: 'Der Tisch ist groß.', tr: 'Big.' }, { de: 'Zwei Tische.' }], suspended: false, createdAt: 1, updatedAt: 1,
    };
    const csv = vocabToCsv([v]);
    expect(csv.startsWith('﻿lemma,type,article')).toBe(true);
    const { rows } = previewImport(parseCsv(csv), []);
    expect(rows[0].errors).toEqual([]);
    expect(rows[0].data).toMatchObject({
      lemma: 'Tisch', type: 'noun', article: 'der', plural: 'Tische', meaning: 'table, "meja"', notes: 'a\nb', level: 'A1',
      examples: [{ de: 'Der Tisch ist groß.', tr: 'Big.' }, { de: 'Zwei Tische.' }],
    });
  });
});

describe('register column (optional, last)', () => {
  const H = HEADER + ',register';
  it('is read when present and validated', () => {
    const { rows } = previewImport(parseCsv(H + '\nHallo,phrase,,,hi,,,,,,Informal\nGuten Tag,phrase,,,hello,,,,,,rude'), []);
    expect(rows[0].data?.register).toBe('informal');
    expect(rows[1].errors).toEqual(['Unknown register "rude"']);
  });
  it('old files without the column still import', () => {
    expect(preview('Hallo,phrase,,,hi').rows[0].data?.register).toBeUndefined();
  });
  it('is exported and round-trips', () => {
    const v: VocabRow = { islandId: 'i', id: '1', lemma: 'Hallo', type: 'phrase', meaning: 'hi', notes: '', tags: [], examples: [], suspended: false, createdAt: 1, updatedAt: 1, register: 'informal' };
    const csv = vocabToCsv([v]);
    expect(csv.split('\r\n')[0].endsWith(',register')).toBe(true);
    expect(previewImport(parseCsv(csv), []).rows[0].data?.register).toBe('informal');
  });
});
