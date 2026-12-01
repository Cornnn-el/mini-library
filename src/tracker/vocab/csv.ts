import type { Article, Example, Level, Register, VocabRow, VocabType } from '../../db/db';
import { ARTICLES, LEVELS, REGISTERS, VOCAB_TYPES } from '../shared/constants';
import { packFor, type LanguagePack } from '../../languages/packs';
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

/** Columns an island's file has: German keeps the original set; other languages drop article and plural and may add reading. */
export function csvColumns(pack: LanguagePack): string[] {
  if (pack.id === 'de') return [...CSV_COLUMNS];
  return ['lemma', 'type', 'meaning', ...(pack.fields.reading ? ['reading'] : []), ...(pack.fields.level ? ['level'] : []), 'tags', 'example_de', 'example_tr', 'notes', ...(pack.fields.register ? ['register'] : [])];
}

export interface ImportVocab {
  lemma: string; type: VocabType; article?: Article; plural?: string; meaning: string; level?: Level;
  tags: string[]; examples: Example[]; notes: string; register?: Register; reading?: string;
}
export interface PreviewRow {
  line: number;
  data?: ImportVocab;
  errors: string[];
  /** id of the existing word, or 'file' when an earlier row in the same file is the same word */
  duplicateOf?: string;
}

const splitList = (s: string) => s.split(/\s*\|\s*/);

export function previewImport(table: string[][], existing: Pick<VocabRow, 'id' | 'lemma' | 'type'>[], pack: LanguagePack = packFor(null)) {
  const topic = pack.id === 'topic';
  const alias: Record<string, string> = topic ? { front: 'lemma', back: 'meaning' } : {};
  const header = (table[0] ?? []).map((h) => h.trim().toLowerCase()).map((h) => alias[h] ?? h);
  const missing = ['lemma', 'meaning'].filter((c) => !header.includes(c));
  if (missing.length) return { rows: [] as PreviewRow[], fatal: `Missing required column(s): ${missing.join(', ')}. First row must be a header, e.g. ${csvColumns(pack).join(',')}.` };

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

    if (!lemmaRaw) errors.push(topic ? 'Missing front of the card' : `Missing ${pack.label} word`);
    let type: VocabType = 'other';
    if (!pack.types.length) { /* topic cards have no type */ } else if (typeRaw) {
      if (VOCAB_TYPES.some((t) => t.id === typeRaw)) type = typeRaw as VocabType;
      else errors.push(`Unknown type "${col(r, 'type')}"`);
    } else if (artRaw && pack.fields.article) type = 'noun';
    if (pack.fields.article && artRaw && !ARTICLES.includes(artRaw as Article)) errors.push(`Unknown article "${col(r, 'article')}"`);
    const regRaw = col(r, 'register').toLowerCase();
    if (pack.fields.register && regRaw && !REGISTERS.some((x) => x.id === regRaw)) errors.push(`Unknown register "${col(r, 'register')}"`);
    if (!meaning) errors.push(topic ? 'Missing back of the card' : 'Missing meaning');
    if (pack.fields.level && lvlRaw && !LEVELS.includes(lvlRaw as Level)) errors.push(`Unknown level "${col(r, 'level')}"`);
    if (errors.length) return { line, errors };

    const de = col(r, 'example_de') ? splitList(col(r, 'example_de')) : [];
    const tr = splitList(col(r, 'example_tr'));
    const data: ImportVocab = {
      lemma: type === 'noun' && pack.id === 'de' ? capFirst(lemmaRaw) : lemmaRaw,
      type, meaning, notes: col(r, 'notes'),
      tags: [...new Set(col(r, 'tags').split(/[;|,]/).map((x) => x.trim().toLowerCase()).filter(Boolean))],
      examples: de.map((d, k) => (tr[k] ? { de: d, tr: tr[k] } : { de: d })).filter((e) => e.de),
    };
    if (artRaw && pack.fields.article) data.article = artRaw as Article;
    if (col(r, 'plural') && pack.fields.plural) data.plural = col(r, 'plural');
    if (lvlRaw && pack.fields.level) data.level = lvlRaw as Level;
    if (regRaw && pack.fields.register) data.register = regRaw as Register;
    if (col(r, 'reading') && pack.fields.reading) data.reading = col(r, 'reading');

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

export function vocabToCsv(items: VocabRow[], pack: LanguagePack = packFor(null)): string {
  const cols = csvColumns(pack);
  const field = (v: VocabRow, name: string): string => {
    switch (name) {
      case 'lemma': return v.lemma;
      case 'type': return v.type;
      case 'article': return v.article ?? '';
      case 'plural': return v.plural ?? '';
      case 'meaning': return v.meaning;
      case 'reading': return v.reading ?? '';
      case 'level': return v.level ?? '';
      case 'tags': return v.tags.join(';');
      case 'example_de': return v.examples.map((e) => e.de).join(' | ');
      case 'example_tr': return v.examples.some((e) => e.tr) ? v.examples.map((e) => e.tr ?? '').join(' | ') : '';
      case 'notes': return v.notes;
      case 'register': return v.register ?? '';
      default: return '';
    }
  };
  const lines = items.map((v) => cols.map((c) => cell(field(v, c))).join(','));
  return '﻿' + [cols.join(','), ...lines].join('\r\n') + '\r\n';
}
