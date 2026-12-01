import { describe, expect, it } from 'vitest';
import { decideMerge, planMerge } from './merge';

describe('decideMerge', () => {
  it('adds when the id does not exist', () => {
    expect(decideMerge('vocab', undefined, { id: 'a', updatedAt: 1 })).toBe('add');
  });
  it('pages and vocab: the newer updatedAt wins, ties keep the existing record', () => {
    expect(decideMerge('pages', { id: 'a', updatedAt: 5 }, { id: 'a', updatedAt: 9 })).toBe('update');
    expect(decideMerge('pages', { id: 'a', updatedAt: 9 }, { id: 'a', updatedAt: 5 })).toBe('skip');
    expect(decideMerge('vocab', { id: 'a', updatedAt: 5 }, { id: 'a', updatedAt: 5 })).toBe('skip');
  });
  it('reviews are append-only: same id is never rewritten', () => {
    expect(decideMerge('reviews', { id: 'r' }, { id: 'r', rating: 1 })).toBe('skip');
    expect(decideMerge('reviews', undefined, { id: 'r' })).toBe('add');
  });
  it('islands: the newer updatedAt wins, like notes', () => {
    expect(decideMerge('islands', { id: 'i', updatedAt: 5 }, { id: 'i', updatedAt: 9 })).toBe('update');
    expect(decideMerge('islands', { id: 'i', updatedAt: 9 }, { id: 'i', updatedAt: 0 })).toBe('skip');
  });
  it('tables without updatedAt keep the existing record', () => {
    for (const t of ['studyLog', 'settings', 'player', 'files'] as const) expect(decideMerge(t, { id: 'x' }, { id: 'x', v: 2 })).toBe('skip');
  });
  it('cards: the one reviewed more recently wins (their schedule is the newer truth)', () => {
    expect(decideMerge('cards', { id: 'c', lastReview: 100 }, { id: 'c', lastReview: 200 })).toBe('update');
    expect(decideMerge('cards', { id: 'c', lastReview: 200 }, { id: 'c', lastReview: 100 })).toBe('skip');
    expect(decideMerge('cards', { id: 'c' }, { id: 'c', lastReview: 1 })).toBe('update');
    expect(decideMerge('cards', { id: 'c', lastReview: 1 }, { id: 'c' })).toBe('skip');
  });
  it('tracks: keep existing, but fill in audio that was missing', () => {
    expect(decideMerge('tracks', { id: 't', audioMissing: true }, { id: 't', hasAudio: true })).toBe('update');
    expect(decideMerge('tracks', { id: 't', audioMissing: true }, { id: 't', hasAudio: false })).toBe('skip');
    expect(decideMerge('tracks', { id: 't' }, { id: 't', hasAudio: true })).toBe('skip');
  });
});

describe('planMerge', () => {
  it('splits incoming rows into add / update / skip and never deletes', () => {
    const existing = new Map([['a', { id: 'a', updatedAt: 1 }], ['b', { id: 'b', updatedAt: 9 }], ['only-here', { id: 'only-here', updatedAt: 1 }]]);
    const plan = planMerge('pages', existing, [{ id: 'a', updatedAt: 5 }, { id: 'b', updatedAt: 5 }, { id: 'c', updatedAt: 1 }]);
    expect(plan.add.map((r) => r.id)).toEqual(['c']);
    expect(plan.update.map((r) => r.id)).toEqual(['a']);
    expect(plan.skip).toBe(1);
  });
  it('the same id twice inside the file is counted once', () => {
    const plan = planMerge('reviews', new Map(), [{ id: 'r' }, { id: 'r' }]);
    expect(plan.add).toHaveLength(1);
    expect(plan.skip).toBe(1);
  });
});
