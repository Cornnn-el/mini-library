import type { Article, Example, Level, Register, VocabRow, VocabType } from '../../db/db';
import { ARTICLES, LEVELS, REGISTERS, VOCAB_TYPES } from '../shared/constants';
import { findDuplicates } from './model';
import { capFirst } from './parse';

/** Minimal CSV reader: quotes, "" escapes, newlines in cells, BOM, auto-detected , ; or tab. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => first.split(c).length - 1;
  const delim = [',', ';', '\t'].reduce((best, c) => (count(c) > count(best) ? c : best), ',');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endCell = () => { row.push(cell); cell = ''; };
  const endRow = () => { endCell(); if (row.some((c) => c !== '')) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delim) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) endRow();
  return rows;
}

export const CSV_COLUMNS = ['lemma', 'type', 'article', 'plural', 'meaning', 'level', 'tags', 'example_de', 'example_tr', 'notes', 'register'] as const;

export interface ImportVocab {
  lemma: string; type: VocabType; article?: Article; plural?: string; meaning: string; level?: Level;
  tags: string[]; examples: Example[]; notes: string; register?: Register;
}
export interface PreviewRow {
  line: number;
  data?: ImportVocab;
  errors: string[];
  /** id of the existing word, or 'file' when an earlier row in the same file is the same word */
  duplicateOf?: string;
}

const splitList = (s: string) => s.split(/\s*\|\s*/);

export function previewImport(table: string[][], existing: Pick<VocabRow, 'id' | 'lemma' | 'type'>[]) {
  const header = (table[0] ?? []).map((h) => h.trim().toLowerCase());
  const missing = ['lemma', 'meaning'].filter((c) => !header.includes(c));
  if (missing.length) return { rows: [] as PreviewRow[], fatal: `Missing required column(s): ${missing.join(', ')}. First row must be a header, e.g. ${CSV_COLUMNS.join(',')}.` };

  const col = (r: string[], name: string) => (r[header.indexOf(name)] ?? '').trim();
  const seen = new Set<string>();
  const rows: PreviewRow[] = table.slice(1).map((r, i) => {
    const errors: string[] = [];
    const line = i + 2;
    const lemmaRaw = col(r, 'lemma');
    const typeRaw = col(r, 'type').toLowerCase();
    const artRaw = col(r, 'article').toLowerCase();
    const meaning = col(r, 'meaning');
    const lvlRaw = col(r, 'level').toUpperCase();

    if (!lemmaRaw) errors.push('Missing German word');
    let type: VocabType = 'other';
    if (typeRaw) {
      if (VOCAB_TYPES.some((t) => t.id === typeRaw)) type = typeRaw as VocabType;
      else errors.push(`Unknown type "${col(r, 'type')}"`);
    } else if (artRaw) type = 'noun';
    if (artRaw && !ARTICLES.includes(artRaw as Article)) errors.push(`Unknown article "${col(r, 'article')}"`);
    const regRaw = col(r, 'register').toLowerCase();
    if (regRaw && !REGISTERS.some((x) => x.id === regRaw)) errors.push(`Unknown register "${col(r, 'register')}"`);
    if (!meaning) errors.push('Missing meaning');
    if (lvlRaw && !LEVELS.includes(lvlRaw as Level)) errors.push(`Unknown level "${col(r, 'level')}"`);
    if (errors.length) return { line, errors };

    const de = col(r, 'example_de') ? splitList(col(r, 'example_de')) : [];
    const tr = splitList(col(r, 'example_tr'));
    const data: ImportVocab = {
      lemma: type === 'noun' ? capFirst(lemmaRaw) : lemmaRaw,
      type, meaning, notes: col(r, 'notes'),
      tags: [...new Set(col(r, 'tags').split(/[;|,]/).map((x) => x.trim().toLowerCase()).filter(Boolean))],
      examples: de.map((d, k) => (tr[k] ? { de: d, tr: tr[k] } : { de: d })).filter((e) => e.de),
    };
    if (artRaw) data.article = artRaw as Article;
    if (col(r, 'plural')) data.plural = col(r, 'plural');
    if (lvlRaw) data.level = lvlRaw as Level;
    if (regRaw) data.register = regRaw as Register;

    const row: PreviewRow = { line, data, errors };
    const key = `${data.type}|${data.lemma.toLocaleLowerCase('de')}`;
    // An earlier row in the same file wins: later copies are always 'file' duplicates.
    const old = findDuplicates(existing, data.lemma, data.type)[0];
    if (seen.has(key)) row.duplicateOf = 'file';
    else if (old) row.duplicateOf = old.id;
    seen.add(key);
    return row;
  });
  return { rows, fatal: null as string | null };
}

const cell = (s: string) => (/[",;\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function vocabToCsv(items: VocabRow[]): string {
  const lines = items.map((v) =>
    [
      v.lemma, v.type, v.article ?? '', v.plural ?? '', v.meaning, v.level ?? '', v.tags.join(';'),
      v.examples.map((e) => e.de).join(' | '),
      v.examples.some((e) => e.tr) ? v.examples.map((e) => e.tr ?? '').join(' | ') : '',
      v.notes, v.register ?? '',
    ].map(cell).join(','),
  );
  return '﻿' + [CSV_COLUMNS.join(','), ...lines].join('\r\n') + '\r\n';
}
