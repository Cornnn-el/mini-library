import { describe, expect, it } from 'vitest';
import { THEME_KEY, loadPref, nextToggle, parsePref, resolveTheme, savePref } from './themePref';

const store = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};
const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };

describe('theme preference', () => {
  it('parses known values and falls back to system', () => {
    expect(parsePref('light')).toBe('light');
    expect(parsePref('night')).toBe('night');
    expect(parsePref('system')).toBe('system');
    expect(parsePref('dark')).toBe('system');
    expect(parsePref(null)).toBe('system');
  });
  it('system follows the operating system, explicit choices win', () => {
    expect(resolveTheme('system', true)).toBe('night');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('night', false)).toBe('night');
  });
  it('the toggle flips what is visible, whatever the preference was', () => {
    expect(nextToggle('system', true)).toBe('light');
    expect(nextToggle('system', false)).toBe('night');
    expect(nextToggle('light', false)).toBe('night');
    expect(nextToggle('night', true)).toBe('light');
  });
  it('is remembered in storage and survives blocked storage', () => {
    const s = store();
    expect(loadPref(s)).toBe('system');
    savePref('night', s);
    expect(s.m.get(THEME_KEY)).toBe('night');
    expect(loadPref(s)).toBe('night');
    expect(loadPref(broken)).toBe('system');
    expect(() => savePref('night', broken)).not.toThrow();
  });
});
