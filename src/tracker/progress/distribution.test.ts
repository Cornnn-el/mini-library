import { describe, expect, it } from 'vitest';
import { MATURE_DAYS, distributions, wordStatuses, type CardLite, type WordLite } from './distribution';

const w = (id: string, o: Partial<WordLite> = {}): WordLite => ({ id, islandId: 'de', createdAt: 0, type: 'noun', tags: [], suspended: false, group: 'article', ...o });
const c = (vocabId: string, state: CardLite['state'], stability?: number): CardLite => ({ vocabId, islandId: 'de', state, due: 0, suspended: false, ...(stability !== undefined ? { stability } : {}) });

describe('wordStatuses', () => {
  const words = ['sus', 'new', 'learn', 'young', 'mature', 'mixed', 'nocards'].map((id) => w(id, id === 'sus' ? { suspended: true } : {}));
  const cards = [
    c('sus', 'review', 99), c('new', 'new'), c('new', 'new'), c('learn', 'learning'), c('learn', 'relearning'),
    c('young', 'review', 20.9), c('young', 'review', 30), // the weakest card decides: under 21 days is young
    c('mature', 'review', MATURE_DAYS), c('mature', 'review', 40), // exactly 21 days is mature
    c('mixed', 'review', 90), c('mixed', 'learning'),
  ];
  const s = wordStatuses(words, cards);
  it('suspended wins, then learning, then review split at 21 days, else new', () => {
    expect(Object.fromEntries(s)).toEqual({ sus: 'suspended', new: 'new', learn: 'learning', young: 'young', mature: 'mature', mixed: 'learning', nocards: 'new' });
  });
});

const german: WordLite[] = [
  w('1', { type: 'noun', level: 'A1', article: 'der' }), w('2', { type: 'noun', level: 'A1', article: 'die' }), w('3', { type: 'noun', article: 'das' }),
  w('4', { type: 'verb', level: 'B1' }), w('5', { type: 'verb', suspended: true }),
];
const status = new Map([['1', 'new'], ['2', 'young'], ['3', 'mature'], ['4', 'learning'], ['5', 'suspended']] as const);
const by = (d: ReturnType<typeof distributions>, id: string) => d.find((x) => x.id === id);

describe('distributions per language pack', () => {
  const d = distributions(german, status);
  it('German: status, type, level and article', () => { expect(d.map((x) => x.id)).toEqual(['status', 'type', 'level', 'article']); });
  it('status slices carry counts and percentages, in a fixed order, empty ones dropped', () => {
    const s = by(d, 'status')!;
    expect(s.total).toBe(5);
    expect(s.slices.map((x) => [x.id, x.count])).toEqual([['new', 1], ['learning', 1], ['young', 1], ['mature', 1], ['suspended', 1]]);
    expect(s.slices[0].pct).toBeCloseTo(20, 10);
  });
  it('type and level, with "Not set" last', () => {
    expect(by(d, 'type')!.slices.map((x) => [x.label, x.count])).toEqual([['Noun', 3], ['Verb', 2]]);
    expect(by(d, 'level')!.slices.map((x) => [x.label, x.count])).toEqual([['A1', 2], ['B1', 1], ['Not set', 2]]);
  });
  it('article: der, die, das and none', () => {
    expect(by(d, 'article')!.slices.map((x) => [x.id, x.count])).toEqual([['der', 1], ['die', 1], ['das', 1], ['none', 2]]);
  });
  it('a language without articles has no article bar', () => {
    const it = german.map((x) => ({ ...x, group: 'plain' as const, article: undefined }));
    expect(distributions(it, status).map((x) => x.id)).toEqual(['status', 'type', 'level']);
  });
});

describe('topic island variant', () => {
  const topic: WordLite[] = [
    w('a', { group: 'topic', tags: ['cell', 'organelle'] }), w('b', { group: 'topic', tags: ['cell'] }), w('c', { group: 'topic', tags: ['dna'] }),
    ...Array.from({ length: 10 }, (_, i) => w('t' + i, { group: 'topic', tags: ['rare' + i] })),
  ];
  const d = distributions(topic, new Map());
  it('status and the 10 most used tags, no type, level or article', () => {
    expect(d.map((x) => x.id)).toEqual(['status', 'tags']);
    const t = by(d, 'tags')!;
    expect(t.slices).toHaveLength(10);
    expect(t.slices.slice(0, 2).map((x) => [x.label, x.count])).toEqual([['cell', 2], ['dna', 1]]); // ties by name
  });
});

describe('All islands merge', () => {
  const merged = [...german, w('i1', { islandId: 'it', group: 'plain', type: 'verb' }), w('b1', { islandId: 'bio', group: 'topic', tags: ['cell'] })];
  const d = distributions(merged, new Map());
  it('status counts every word, type and level only language words, article only article packs, tags only topic words', () => {
    expect(by(d, 'status')!.total).toBe(7);
    expect(by(d, 'type')!.total).toBe(6);
    expect(by(d, 'level')!.total).toBe(6);
    expect(by(d, 'article')!.total).toBe(5);
    expect(by(d, 'tags')!.total).toBe(1);
  });
  it('shows only what applies: no topic words, no tags bar', () => { expect(by(distributions(german, new Map()), 'tags')).toBeUndefined(); });
});

describe('tiny data', () => { it('no words, no bars', () => { expect(distributions([], new Map())).toEqual([]); }); });
