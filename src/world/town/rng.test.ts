import { describe, expect, it } from 'vitest';
import { mulberry32, noAdjacentRepeats } from './rng';

describe('seeded rng', () => {
  it('same seed gives the same sequence, another seed differs', () => {
    const a = mulberry32(7), b = mulberry32(7), c = mulberry32(8);
    const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()];
    expect(sa).toEqual(sb);
    expect(sa).not.toEqual(sc);
    sa.forEach((v) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1); });
  });
  it('noAdjacentRepeats never puts equal neighbours together (n >= 2 choices)', () => {
    const r = mulberry32(3);
    const seq = noAdjacentRepeats(r, 5, 200);
    expect(seq).toHaveLength(200);
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    expect(new Set(seq).size).toBe(5);
  });
  it('one choice just repeats it', () => expect(noAdjacentRepeats(mulberry32(1), 1, 3)).toEqual([0, 0, 0]));
  it('is deterministic', () => expect(noAdjacentRepeats(mulberry32(9), 4, 20)).toEqual(noAdjacentRepeats(mulberry32(9), 4, 20)));
});
