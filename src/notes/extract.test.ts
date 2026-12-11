import { describe, expect, it } from 'vitest';
import { headingsOf, linkTargets, plainText } from './extract';

const t = (text: string) => ({ type: 'text', text, styles: {} });
const block = (type: string, content: unknown, extra: Record<string, unknown> = {}) => ({ id: type + Math.random(), type, props: {}, content, children: [], ...extra });

describe('plainText', () => {
  it('joins blocks with newlines and reads links and styled text', () => {
    const doc = [block('paragraph', [t('Hallo '), { type: 'link', href: 'x', content: [t('Welt')] }]), block('heading', [t('Titel')], { props: { level: 2 } })];
    expect(plainText(doc)).toBe('Hallo Welt\nTitel');
  });
  it('reads callouts, nested toggle children and list items', () => {
    const doc = [block('toggleListItem', [t('Parent')], { children: [block('callout', [t('Rule: Verb second')], { props: { variant: 'rule', icon: '📏' } })] })];
    expect(plainText(doc)).toBe('Parent\nRule: Verb second');
  });
  it('reads table cells (plain and wrapped)', () => {
    const table = { type: 'tableContent', rows: [{ cells: [[t('der')], { type: 'tableCell', content: [t('Mann')], props: {} }] }, { cells: [[t('die')], [t('Frau')]] }] };
    expect(plainText([block('table', table)])).toBe('der Mann\ndie Frau');
  });
  it('writes chips through the resolver and skips them without one', () => {
    const doc = [block('paragraph', [t('See '), { type: 'pageLink', props: { pageId: 'p1' } }, t(' and '), { type: 'wordLink', props: { wordId: 'w1' } }])];
    expect(plainText(doc)).toBe('See  and ');
    expect(plainText(doc, (c) => ('pageId' in c ? 'Grammar' : 'Haus'))).toBe('See Grammar and Haus');
  });
  it('survives junk', () => {
    expect(plainText([null, 3, { type: 'paragraph' }, { content: 'x' }] as unknown[])).toBe('');
    expect(plainText(undefined as unknown as unknown[])).toBe('');
  });
});

describe('linkTargets', () => {
  it('lists each linked page and word once, including inside nested blocks and tables', () => {
    const chipP = { type: 'pageLink', props: { pageId: 'p1' } };
    const chipW = { type: 'wordLink', props: { wordId: 'w1' } };
    const doc = [
      block('paragraph', [chipP, chipP, chipW]),
      block('callout', [{ type: 'pageLink', props: { pageId: 'p2' } }], { children: [block('paragraph', [chipW])] }),
      block('table', { type: 'tableContent', rows: [{ cells: [[{ type: 'wordLink', props: { wordId: 'w2' } }]] }] }),
    ];
    expect(linkTargets(doc)).toEqual({ pages: ['p1', 'p2'], words: ['w1', 'w2'] });
  });
  it('is empty for a document without chips', () => {
    expect(linkTargets([block('paragraph', [t('x')])])).toEqual({ pages: [], words: [] });
  });
});

describe('headingsOf', () => {
  it('returns levels 1-3 in order with ids and text, also from toggle headings and children', () => {
    const doc = [
      block('heading', [t('One')], { id: 'a', props: { level: 1 } }),
      block('heading', [t('Two '), t('b')], { id: 'b', props: { level: 2, isToggleable: true }, children: [block('heading', [t('Three')], { id: 'c', props: { level: 3 } })] }),
      block('heading', [t('Four')], { id: 'd', props: { level: 4 } }),
      block('paragraph', [t('p')]),
    ];
    expect(headingsOf(doc)).toEqual([{ id: 'a', level: 1, text: 'One' }, { id: 'b', level: 2, text: 'Two b' }, { id: 'c', level: 3, text: 'Three' }]);
  });
  it('skips empty headings', () => {
    expect(headingsOf([block('heading', [], { props: { level: 1 } })])).toEqual([]);
  });
});
