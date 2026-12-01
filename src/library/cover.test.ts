import { describe, expect, it } from 'vitest';
import { coverSize } from './cover';

describe('coverSize', () => {
  it('leaves small pictures alone', () => expect(coverSize(800, 300)).toEqual({ w: 800, h: 300 }));
  it('scales a wide photo to the width limit', () => expect(coverSize(2800, 1400)).toEqual({ w: 1400, h: 700 }));
  it('scales a tall photo to the height limit', () => expect(coverSize(700, 2800)).toEqual({ w: 175, h: 700 }));
});
