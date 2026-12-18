import { describe, expect, it } from 'vitest';
import type { CardLite, WordLite } from './distribution';
import { computeInsights, insightsFor, type InsightInput } from './insights';
import type { RetentionRow } from './retention';

const DAY = 86_400_000, NOON = new Date(2026, 2, 12, 12).getTime();
const base: InsightInput = { today: '2026-03-12', rolloverHour: 4, words: [], cards: [], retentionRows: [], reviewMs: 0, log: [] };

describe('computeInsights on empty and tiny data', () => {
  it('empty: zeros, gaps and no bars, no NaN anywhere', () => {
    const r = computeInsights(base, '3m');
    expect(r.tiles).toEqual({ total: 0, week: 0, month: 0 });
    expect(r.weekly.average).toBe(0);
    expect(r.retention30.rate).toBeNull();
    expect(r.dist).toEqual([]);
    expect(r.upcoming.total).toBe(0);
    expect(r.time.hours).toBe(0);
    expect(JSON.stringify(r)).not.toMatch(/NaN|Infinity/);
  });
  it('one word, one card: still sane', () => {
    const r = computeInsights({ ...base, words: [{ id: 'a', islandId: 'x', createdAt: NOON, type: 'noun', tags: [], suspended: false, group: 'plain' }], cards: [] }, 'all');
    expect(r.tiles).toEqual({ total: 1, week: 1, month: 1 });
    expect(r.growth.points).toHaveLength(1);
    expect(r.dist.map((d) => d.id)).toEqual(['status', 'type', 'level']);
  });
});

describe('insightsFor memoizes per data object and range', () => {
  it('same data and range gives the same object, another range recomputes', () => {
    const d = { ...base };
    const a = insightsFor(d, '3m');
    expect(insightsFor(d, '3m')).toBe(a);
    expect(insightsFor(d, '12m')).not.toBe(a);
    expect(insightsFor({ ...base }, '3m')).not.toBe(a);
  });
});

describe('performance guard: 2000 words and 20000 review rows', () => {
  const words: WordLite[] = Array.from({ length: 2000 }, (_, i) => ({ id: 'w' + i, islandId: 'de', createdAt: NOON - (i % 400) * DAY, type: i % 3 ? 'noun' : 'verb', level: i % 5 ? 'A2' : undefined, article: i % 3 ? 'der' : undefined, tags: [], suspended: i % 50 === 0, group: 'article' }));
  const cards: CardLite[] = words.flatMap((w, i) => [0, 1].map((k): CardLite => ({ vocabId: w.id, islandId: 'de', state: (['new', 'learning', 'review', 'review'] as const)[(i + k) % 4], due: NOON + ((i % 30) - 10) * DAY, suspended: w.suspended, stability: (i % 60) + 1 })));
  const retentionRows: RetentionRow[] = Array.from({ length: 20000 }, (_, i) => ({ ts: NOON - (i % 400) * DAY - (i % 24) * 3_600_000, mode: i % 9 ? 'scheduled' : 'free', prevState: i % 4 ? 'review' : 'learning', rating: ((i % 4) + 1) as 1 | 2 | 3 | 4 }));
  const input: InsightInput = { ...base, words, cards, retentionRows, reviewMs: 20000 * 6000, log: Array.from({ length: 300 }, (_, i) => ({ minutes: 10 + (i % 40), category: 'grammar' as const })) };
  it('builds every chart dataset in under 150 ms (best of three runs)', () => {
    computeInsights(input, 'all'); // warm up the JIT, as the real tab is warm after the first paint
    let best = Infinity;
    for (let i = 0; i < 3; i++) { const t0 = performance.now(); computeInsights({ ...input }, 'all'); best = Math.min(best, performance.now() - t0); }
    expect(best).toBeLessThan(150);
  });
});
