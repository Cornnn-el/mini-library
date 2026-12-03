import { describe, expect, it } from 'vitest';
import { loadViewMode, nextViewMode, saveViewMode, VIEW_MODE_KEY } from './viewMode';

const fake = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

describe('view mode persistence', () => {
  it('defaults to third person', () => expect(loadViewMode(fake())).toBe('third'));
  it('remembers first person across loads', () => {
    const s = fake();
    saveViewMode('first', s);
    expect(s.m.get(VIEW_MODE_KEY)).toBe('first');
    expect(loadViewMode(s)).toBe('first');
  });
  it('ignores junk and survives storage that throws', () => {
    const s = fake(); s.m.set(VIEW_MODE_KEY, 'sideways');
    expect(loadViewMode(s)).toBe('third');
    const bad = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadViewMode(bad)).toBe('third');
    expect(() => saveViewMode('first', bad)).not.toThrow();
  });
  it('toggles between the two modes', () => {
    expect(nextViewMode('third')).toBe('first');
    expect(nextViewMode('first')).toBe('third');
  });
  it('is not part of a backup: the key is not read by the backup exporter', async () => {
    const src = (await import('../backup/exporter.ts?raw')).default as string;
    expect(src.includes(VIEW_MODE_KEY)).toBe(false);
  });
});
