import { describe, expect, it } from 'vitest';
import { kitLease } from './kitRelease';

/** Runs queued callbacks by hand, so the tests decide when "a tick later" happens. */
const manual = () => { const q: (() => void)[] = []; return { defer: (f: () => void) => { q.push(f); }, flush: () => { while (q.length) q.shift()!(); } }; };

describe('kit lease', () => {
  it('frees the kit one tick after the scene that used it is gone, not before', () => {
    const t = manual(); let freed = 0;
    const lease = kitLease({ dispose: () => { freed++; } }, t.defer);
    lease.acquire(); lease.release();
    expect(freed).toBe(0);
    t.flush();
    expect(freed).toBe(1);
  });
  it('keeps the kit when the scene is mounted again before the tick (React StrictMode)', () => {
    const t = manual(); let freed = 0;
    const lease = kitLease({ dispose: () => { freed++; } }, t.defer);
    lease.acquire(); lease.release(); lease.acquire();
    t.flush();
    expect(freed).toBe(0);
    lease.release(); t.flush();
    expect(freed).toBe(1);
  });
});
