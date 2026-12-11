import { describe, expect, it } from 'vitest';
import { SearchIndex, highlight, snippet, tokenize } from './searchIndex';

const page = (id: string, title: string, body: string, islandId = 'i1') => ({ id, islandId, title, body });
const word = (id: string, lemma: string, meaning = '', extra = '', islandId = 'i1') => ({ id, islandId, lemma, meaning, extra });

describe('tokenize / normalization', () => {
  it('folds umlauts, eszett and case, and keeps offsets into the original text', () => {
    const t = tokenize('Die Straße über');
    expect(t.map((x) => x.folded)).toEqual(['die', 'strasse', 'uber']);
    expect('Die Straße über'.slice(t[1].start, t[1].end)).toBe('Straße');
  });
});

describe('SearchIndex', () => {
  it('finds without diacritics: uber -> über, strasse -> Straße', () => {
    const ix = new SearchIndex();
    ix.setWord(word('w1', 'über', 'over'));
    ix.setWord(word('w2', 'Straße', 'street'));
    expect(ix.search('uber').map((h) => h.id)).toEqual(['w1']);
    expect(ix.search('strasse').map((h) => h.id)).toEqual(['w2']);
    expect(ix.search('STRAẞE').map((h) => h.id)).toEqual(['w2']);
  });
  it('matches prefixes and needs every token', () => {
    const ix = new SearchIndex();
    ix.setPage(page('p1', 'Perfekt', 'haben oder sein mit Partizip'));
    ix.setPage(page('p2', 'Präteritum', 'nur haben'));
    expect(ix.search('perf').map((h) => h.id)).toEqual(['p1']);
    expect(ix.search('hab sein').map((h) => h.id)).toEqual(['p1']);
    expect(ix.search('hab').map((h) => h.id).sort()).toEqual(['p1', 'p2']);
    expect(ix.search('zzz')).toEqual([]);
    expect(ix.search('   ')).toEqual([]);
  });
  it('ranks title above lemma-less body hits and lemma above meaning', () => {
    const ix = new SearchIndex();
    ix.setPage(page('body', 'Notes', 'we talk about Haus here'));
    ix.setPage(page('title', 'Haus', 'nothing'));
    ix.setWord(word('mean', 'building', 'Haus'));
    ix.setWord(word('lem', 'Haus', 'house'));
    expect(ix.search('haus').map((h) => h.id)).toEqual(expect.arrayContaining(['title', 'lem', 'mean', 'body']));
    const order = ix.search('haus').map((h) => h.id);
    expect(order.indexOf('title')).toBeLessThan(order.indexOf('body'));
    expect(order.indexOf('lem')).toBeLessThan(order.indexOf('mean'));
    expect(order.indexOf('mean')).toBeLessThan(order.indexOf('body'));
  });
  it('exact word beats a longer word with the same prefix', () => {
    const ix = new SearchIndex();
    ix.setWord(word('long', 'Hausaufgabe'));
    ix.setWord(word('exact', 'Haus'));
    expect(ix.search('haus').map((h) => h.id)).toEqual(['exact', 'long']);
  });
  it('filters by island and searches all islands when none is given', () => {
    const ix = new SearchIndex();
    ix.setWord(word('a', 'Haus', '', '', 'i1'));
    ix.setWord(word('b', 'Haus', '', '', 'i2'));
    expect(ix.search('haus', { islandId: 'i1' }).map((h) => h.id)).toEqual(['a']);
    expect(ix.search('haus').map((h) => h.id).sort()).toEqual(['a', 'b']);
  });
  it('updates incrementally: replace, remove, removeIsland', () => {
    const ix = new SearchIndex();
    ix.setPage(page('p', 'Alt', 'old text'));
    ix.setPage(page('p', 'Neu', 'fresh text'));
    expect(ix.search('old')).toEqual([]);
    expect(ix.search('fresh').map((h) => h.id)).toEqual(['p']);
    ix.setWord(word('w', 'Katze', '', '', 'i2'));
    ix.removeIsland('i2');
    expect(ix.search('katze')).toEqual([]);
    ix.remove('page', 'p');
    expect(ix.search('fresh')).toEqual([]);
    expect(ix.size).toBe(0);
  });
  it('a page and a word with the same id do not collide', () => {
    const ix = new SearchIndex();
    ix.setPage(page('same', 'Haus', ''));
    ix.setWord(word('same', 'Haus'));
    expect(ix.search('haus').map((h) => h.kind).sort()).toEqual(['page', 'word']);
  });
  it('gives a body snippet with highlight marks for page hits', () => {
    const ix = new SearchIndex();
    ix.setPage(page('p', 'T', 'x '.repeat(60) + 'Die Straße ist lang ' + 'y '.repeat(60)));
    const hit = ix.search('strasse')[0];
    expect(hit.snippet).toBeDefined();
    const s = hit.snippet!;
    expect(s.text.length).toBeLessThan(140);
    expect(s.marks.map(([a, b]) => s.text.slice(a, b))).toEqual(['Straße']);
  });
  it('limits results', () => {
    const ix = new SearchIndex();
    for (let i = 0; i < 30; i++) ix.setWord(word('w' + i, 'Haus' + i));
    expect(ix.search('haus', { limit: 5 })).toHaveLength(5);
  });
  it('searches 2000 words and 300 pages in well under 30 ms per query', () => {
    const ix = new SearchIndex();
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const syl = ['ba', 'ke', 'li', 'mo', 'nu', 'ra', 'so', 'tü', 'ße', 'ä'];
    const w = () => Array.from({ length: 2 + Math.floor(rnd() * 3) }, () => syl[Math.floor(rnd() * syl.length)]).join('');
    for (let i = 0; i < 2000; i++) ix.setWord(word('w' + i, w() + i, w(), w() + ' ' + w()));
    for (let i = 0; i < 300; i++) ix.setPage(page('p' + i, w() + ' ' + w(), Array.from({ length: 400 }, w).join(' ')));
    ix.search('ba'); // first call may sort the token list
    const qs = ['ba', 'keli', 'moß', 'türa ba', 'x'];
    const t0 = performance.now();
    for (let r = 0; r < 4; r++) for (const q of qs) ix.search(q, { limit: 30 });
    const per = (performance.now() - t0) / (4 * qs.length);
    expect(per).toBeLessThan(30);
  });
});

describe('highlight / snippet', () => {
  it('marks every word that starts with a query token', () => {
    expect(highlight('Straße und Strand', ['stra']).map(([a, b]) => 'Straße und Strand'.slice(a, b))).toEqual(['Straße', 'Strand']);
  });
  it('snippet centres on the first match and keeps marks inside the window', () => {
    const s = snippet('a '.repeat(100) + 'Haus ' + 'b '.repeat(100), ['haus'], 60)!;
    expect(s.text).toContain('Haus');
    expect(s.marks).toHaveLength(1);
    expect(s.text.slice(s.marks[0][0], s.marks[0][1])).toBe('Haus');
  });
  it('snippet is undefined when nothing matches', () => {
    expect(snippet('nothing here', ['haus'])).toBeUndefined();
  });
});
