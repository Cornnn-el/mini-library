import { describe, expect, it } from 'vitest';
import { SearchIndex, highlight, parseQuery, snippet, tokenize } from './searchIndex';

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
    // literal queries scan folded text; the first one builds it, later ones must stay fast too
    ix.search('ke+');
    const t1 = performance.now();
    const ls = ['ke+', 'ßa=', 'tü#', '(ba)'];
    for (let r = 0; r < 4; r++) for (const q of ls) ix.search(q, { limit: 30 });
    expect((performance.now() - t1) / (4 * ls.length)).toBeLessThan(30);
  });
});

describe('highlight / snippet', () => {
  it('marks every word that starts with a query token', () => {
    expect(highlight('Straße und Strand', parseQuery('stra')).map(([a, b]) => 'Straße und Strand'.slice(a, b))).toEqual(['Straße', 'Strand']);
  });
  it('snippet centres on the first match and keeps marks inside the window', () => {
    const s = snippet('a '.repeat(100) + 'Haus ' + 'b '.repeat(100), parseQuery('haus'), 60)!;
    expect(s.text).toContain('Haus');
    expect(s.marks).toHaveLength(1);
    expect(s.text.slice(s.marks[0][0], s.marks[0][1])).toBe('Haus');
  });
  it('snippet is undefined when nothing matches', () => {
    expect(snippet('nothing here', parseQuery('haus'))).toBeUndefined();
  });
});

const marked = (text: string, q: string) => highlight(text, parseQuery(q)).map(([a, b]) => text.slice(a, b));
const ids = (idx: SearchIndex, q: string) => idx.search(q).map((h) => h.id).sort();

describe('literal queries (any character that is not a letter, digit or space)', () => {
  const idx = () => {
    const i = new SearchIndex();
    i.setPage(page('code', 'Loops', 'for (let i = 0; i < n; i++) { total += i; }'));
    i.setPage(page('prose', 'Prose', 'It is in the inside of it. I like it.'));
    i.setPage(page('cpp', 'Languages', 'C++ and C# and C are different. a=b means assign.'));
    i.setPage(page('arrow', 'Arrows', 'const f = (x) => x + 1;'));
    i.setWord(word('w1', 'Größe', 'size, i++ in docs'));
    return i;
  };
  it('parseQuery: literal only when a non-letter, non-digit, non-space character is present', () => {
    expect(parseQuery('  i++ ').literal).toBe('i++');
    expect(parseQuery('++').literal).toBe('++');
    expect(parseQuery('über straße').literal).toBeUndefined();
    expect(parseQuery('über straße').tokens).toEqual(['uber', 'strasse']);
  });
  it('"i++" finds only documents containing it and marks only those characters', () => {
    expect(ids(idx(), 'i++')).toEqual(['code', 'w1']);
    expect(marked('for (...; i++) { i++ }', 'i++')).toEqual(['i++', 'i++']);
    expect(marked('is in inside it', 'i++')).toEqual([]);
  });
  it('"c++", "C#", "a=b" and "=>" are literals, case-insensitive', () => {
    expect(ids(idx(), 'c++')).toEqual(['cpp']);
    expect(ids(idx(), 'C#')).toEqual(['cpp']);
    expect(ids(idx(), 'A=B')).toEqual(['cpp']);
    expect(ids(idx(), '=>')).toEqual(['arrow']);
    expect(marked('C++ and c++', 'C++')).toEqual(['C++', 'c++']);
    expect(marked('x => y', '=>')).toEqual(['=>']);
  });
  it('a query of symbols only works', () => {
    expect(ids(idx(), '++')).toEqual(['code', 'cpp', 'w1']);
  });
  it('folds diacritics inside a literal and maps marks back to the original text', () => {
    const i = new SearchIndex();
    i.setPage(page('a', 'Maße', 'Die Straße (über) alles'));
    expect(ids(i, '(uber)')).toEqual(['a']);
    expect(ids(i, 'strasse )')).toEqual([]);
    expect(marked('Die Straße (über) alles', '(uber)')).toEqual(['(über)']);
    expect(marked('Die Straße (über)', 'ße (')).toEqual(['ße (']);
  });
  it('keeps spaces inside the literal: "a = b" is not "a=b"', () => {
    const i = new SearchIndex();
    i.setPage(page('x', 'x', 'a = b'));
    expect(ids(i, 'a = b;')).toEqual([]);
    expect(ids(i, 'a = b')).toEqual(['x']); // no symbol besides "=" ... literal
    expect(ids(i, 'a=b')).toEqual([]);
  });
  it('ranks literal in title/lemma above meaning above body', () => {
    const i = new SearchIndex();
    i.setPage(page('body', 'zzz', 'uses i++ here'));
    i.setWord(word('mean', 'zzz', 'i++ operator'));
    i.setPage(page('title', 'i++ tricks', 'nothing'));
    i.setWord(word('lemma', 'i++', 'x'));
    const r = i.search('i++').map((h) => h.id);
    expect(r.slice(0, 2).sort()).toEqual(['lemma', 'title']);
    expect(r.slice(2)).toEqual(['mean', 'body']);
  });
  it('snippets mark only the literal', () => {
    const h = idx().search('i++').find((x) => x.id === 'code')!;
    expect(h.snippet!.marks.map(([a, b]) => h.snippet!.text.slice(a, b))).toEqual(['i++']);
  });
  it('stays current after incremental updates', () => {
    const i = idx();
    i.setPage(page('code', 'Loops', 'no more increments'));
    expect(ids(i, 'i++')).toEqual(['w1']);
    i.remove('word', 'w1');
    expect(ids(i, 'i++')).toEqual([]);
  });
  it('respects the island filter', () => {
    const i = new SearchIndex();
    i.setPage(page('a', 't', 'x++', 'i1')); i.setPage(page('b', 't', 'x++', 'i2'));
    expect(i.search('x++', { islandId: 'i2' }).map((h) => h.id)).toEqual(['b']);
  });
});

describe('word queries: one-letter token and several tokens', () => {
  it('a one-letter token matches whole words only', () => {
    const i = new SearchIndex();
    i.setPage(page('a', 't1', 'plan A is good'));
    i.setPage(page('b', 't2', 'it is in the inside'));
    expect(ids(i, 'a')).toEqual(['a']);
    expect(marked('a apple is a', 'a')).toEqual(['a', 'a']);
    expect(marked('is in inside it', 'i')).toEqual([]);
  });
  it('a one-letter token next to a longer one still needs the whole word', () => {
    const i = new SearchIndex();
    i.setPage(page('a', 't', 'x marks the spot'));
    i.setPage(page('b', 't', 'xylophone marks'));
    expect(ids(i, 'x marks')).toEqual(['a']);
    expect(marked('x xylophone marks mark', 'x mar')).toEqual(['x', 'marks', 'mark']);
  });
  it('two-letter tokens still match prefixes', () => {
    expect(marked('inside in it', 'in')).toEqual(['inside', 'in']);
  });
});

describe('highlight equals match', () => {
  it('for random queries a document is found exactly when its text is highlighted, and nothing else is', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const alphabet = ['a', 'b', 'i', 'ü', 'ß', 's', '+', '=', '#', ' ', 'C', '1', '(', ')'];
    const gen = (n: number) => Array.from({ length: n }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join('');
    for (let round = 0; round < 300; round++) {
      const text = gen(25);
      const q = gen(1 + Math.floor(rnd() * 4));
      const pq = parseQuery(q);
      if (!pq.literal && !pq.tokens.length) continue;
      const i = new SearchIndex();
      i.setPage(page('d', '', text));
      const found = i.search(q).length > 0;
      const marks = highlight(text, pq);
      expect(marks.length > 0, JSON.stringify([text, q])).toBe(found);
      for (const [a, b] of marks) {
        const piece = text.slice(a, b);
        if (pq.literal) expect(tokenizeLiteral(piece), JSON.stringify([text, q])).toContain(pq.literal.toLowerCase().replace(/[ß]/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
        else expect(pq.tokens.some((t) => tokenize(piece)[0]?.folded.startsWith(t))).toBe(true);
      }
    }
  });
});
const tokenizeLiteral = (piece: string) => piece.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
