import { describe, expect, it } from 'vitest';
import type { CardRow, CardState } from '../../db/db';
import { buildQueue, shouldRequeue } from './queue';

const NOW = 1_000_000_000;
const END = NOW + 10 * 3_600_000; // end of study day
const MIN = 60_000;
let n = 0;
const card = (o: Partial<CardRow> & { state: CardState }): CardRow => ({
  islandId: 'i',
  id: 'c' + n++, vocabId: 'v' + n, key: 'recognition', kind: 'recognition', due: NOW, suspended: false, createdAt: n, ...o,
});
const base = { now: NOW, dayEnd: END, newLeft: 10, reviewsLeft: 100, introducedVocab: new Set<string>(), learnAheadMs: 20 * MIN };

describe('buildQueue', () => {
  it('orders learning first, then reviews, then new', () => {
    const l = card({ state: 'learning', due: NOW + 5 * MIN });
    const r = card({ state: 'review', due: NOW - 1000 });
    const nw = card({ state: 'new' });
    const q = buildQueue([nw, r, l], base);
    expect(q.ids).toEqual([l.id, r.id, nw.id]);
    expect(q.counts).toEqual({ learning: 1, review: 1, new: 1 });
  });
  it('skips suspended cards and cards not due yet', () => {
    const s = card({ state: 'review', suspended: true });
    const future = card({ state: 'review', due: END + 1 });
    const farLearn = card({ state: 'learning', due: NOW + 30 * MIN });
    expect(buildQueue([s, future, farLearn], base).ids).toEqual([]);
  });
  it('a review due later today (before the day ends) is included', () => {
    const r = card({ state: 'review', due: END - 1 });
    expect(buildQueue([r], base).ids).toEqual([r.id]);
  });
  it('respects the daily limits for new and review cards, oldest first', () => {
    const revs = [1, 2, 3].map((i) => card({ state: 'review', due: NOW - i * 1000 }));
    const news = [1, 2, 3].map(() => card({ state: 'new' }));
    const q = buildQueue([...news, ...revs], { ...base, newLeft: 2, reviewsLeft: 2 });
    expect(q.counts).toEqual({ learning: 0, review: 2, new: 2 });
    expect(q.ids.slice(0, 2)).toEqual([revs[2].id, revs[1].id]); // most overdue first
    expect(q.ids.slice(2)).toEqual([news[0].id, news[1].id]);
  });
  it('learning cards ignore the review limit', () => {
    const l = card({ state: 'relearning', due: NOW });
    expect(buildQueue([l], { ...base, reviewsLeft: 0 }).ids).toEqual([l.id]);
  });
  it('introduces only one new card per word, and none for words already started today', () => {
    const a1 = card({ state: 'new', vocabId: 'A', key: 'recognition' });
    const a2 = card({ state: 'new', vocabId: 'A', key: 'production', kind: 'production' });
    const b1 = card({ state: 'new', vocabId: 'B' });
    const q = buildQueue([a2, a1, b1], { ...base, introducedVocab: new Set(['B']) });
    expect(q.ids).toEqual([a1.id]);
  });
});

describe('shouldRequeue', () => {
  it('learning card due within the learn-ahead window stays in the session', () => {
    expect(shouldRequeue(card({ state: 'learning', due: NOW + 10 * MIN }), NOW, 20 * MIN)).toBe(true);
    expect(shouldRequeue(card({ state: 'learning', due: NOW + 30 * MIN }), NOW, 20 * MIN)).toBe(false);
    expect(shouldRequeue(card({ state: 'review', due: NOW + MIN }), NOW, 20 * MIN)).toBe(false);
  });
});
