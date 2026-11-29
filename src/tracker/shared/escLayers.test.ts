import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasEscLayer, pushEscLayer, runTopEscLayer } from './escLayers';

const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).forEach((c) => c()); });
const push = (fn: () => void) => { const off = pushEscLayer(fn); cleanups.push(off); return off; };

describe('escLayers', () => {
  it('closes only the topmost layer, then the next one', () => {
    const a = vi.fn(), b = vi.fn();
    push(a); const offB = push(b);
    expect(runTopEscLayer()).toBe(true);
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    offB();
    expect(runTopEscLayer()).toBe(true);
    expect(a).toHaveBeenCalledTimes(1);
  });
  it('reports when no layer is open so the library itself can close', () => {
    expect(hasEscLayer()).toBe(false);
    expect(runTopEscLayer()).toBe(false);
    push(() => {});
    expect(hasEscLayer()).toBe(true);
  });
});
