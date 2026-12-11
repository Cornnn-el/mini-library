import { describe, expect, it } from 'vitest';
import { LinkIndex, resolvePageChip, resolveWordChip, shortMeaning } from './links';

describe('LinkIndex (backlinks)', () => {
  it('lists the pages that link to a page and to a word, without the page itself', () => {
    const ix = new LinkIndex();
    ix.set('a', 'i1', { pages: ['b'], words: ['w1'] });
    ix.set('c', 'i1', { pages: ['b', 'c'], words: [] });
    expect(ix.linkedFrom('b').sort()).toEqual(['a', 'c']);
    expect(ix.linkedFrom('c')).toEqual([]); // a page that mentions itself is not "linked from" itself
    expect(ix.mentionedIn('w1')).toEqual(['a']);
    expect(ix.mentionedIn('nope')).toEqual([]);
  });
  it('re-saving a page replaces its old links', () => {
    const ix = new LinkIndex();
    ix.set('a', 'i1', { pages: ['b'], words: ['w1'] });
    ix.set('a', 'i1', { pages: ['c'], words: [] });
    expect(ix.linkedFrom('b')).toEqual([]);
    expect(ix.linkedFrom('c')).toEqual(['a']);
    expect(ix.mentionedIn('w1')).toEqual([]);
  });
  it('deleting a page removes its outgoing links; links pointing at it stay until the source is edited', () => {
    const ix = new LinkIndex();
    ix.set('a', 'i1', { pages: ['b'], words: [] });
    ix.set('b', 'i1', { pages: ['a'], words: [] });
    ix.remove('a');
    expect(ix.linkedFrom('b')).toEqual([]);
    expect(ix.linkedFrom('a')).toEqual(['b']);
  });
  it('deleting an island drops its pages and their links, and other islands are untouched', () => {
    const ix = new LinkIndex();
    ix.set('a', 'i1', { pages: ['b'], words: ['w'] });
    ix.set('x', 'i2', { pages: ['y'], words: ['v'] });
    ix.removeIsland('i1');
    expect(ix.linkedFrom('b')).toEqual([]);
    expect(ix.mentionedIn('w')).toEqual([]);
    expect(ix.linkedFrom('y')).toEqual(['x']);
  });
  it('never reports a source from another island (links stay inside the island)', () => {
    const ix = new LinkIndex();
    ix.set('a', 'i1', { pages: ['b'], words: [] });
    expect(ix.linkedFrom('b', 'i2')).toEqual([]);
    expect(ix.linkedFrom('b', 'i1')).toEqual(['a']);
  });
});

describe('chip resolution', () => {
  const pages = new Map([['p1', { title: 'Perfekt', icon: '📘', islandId: 'i1' }], ['p2', { title: '', islandId: 'i1' }]]);
  const words = new Map([['w1', { lemma: 'Haus', article: 'das' as const, meaning: 'house; home, building', islandId: 'i1' }]]);
  it('shows the current title, so a rename shows up', () => {
    expect(resolvePageChip('p1', pages)).toEqual({ deleted: false, label: 'Perfekt', icon: '📘' });
    pages.set('p1', { title: 'Perfekt 2', icon: '📘', islandId: 'i1' });
    expect(resolvePageChip('p1', pages)).toMatchObject({ label: 'Perfekt 2' });
  });
  it('untitled pages read "Untitled"', () => {
    expect(resolvePageChip('p2', pages)).toMatchObject({ label: 'Untitled' });
  });
  it('a missing target is a deleted chip', () => {
    expect(resolvePageChip('gone', pages)).toEqual({ deleted: true, label: 'deleted' });
    expect(resolveWordChip('gone', words)).toEqual({ deleted: true, label: 'deleted' });
  });
  it('word chips carry article, lemma and a short meaning', () => {
    expect(resolveWordChip('w1', words)).toEqual({ deleted: false, article: 'das', lemma: 'Haus', meaning: 'house' });
  });
  it('a target in another island counts as deleted for this island', () => {
    expect(resolvePageChip('p1', pages, 'i2')).toEqual({ deleted: true, label: 'deleted' });
    expect(resolveWordChip('w1', words, 'i2')).toEqual({ deleted: true, label: 'deleted' });
  });
  it('shortMeaning keeps the first sense and trims long text', () => {
    expect(shortMeaning('to go; to walk')).toBe('to go');
    expect(shortMeaning('a very long meaning that goes on and on and on', 20)).toBe('a very long meaning…');
    expect(shortMeaning('')).toBe('');
  });
});
