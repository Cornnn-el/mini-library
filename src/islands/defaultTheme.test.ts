import { describe, expect, it } from 'vitest';
import { defaultThemeId, themeAfterChange } from './defaultTheme';

describe('default theme for a new island', () => {
  it.each([['ja', 'japan'], ['ko', 'japan'], ['zh', 'japan'], ['it', 'mediterranean'], ['es', 'mediterranean'], ['fr', 'mediterranean'],
    ['pt', 'mediterranean'], ['el', 'mediterranean'], ['de', 'german'], ['nl', 'german'], ['en', 'german']])('%s -> %s', (code, theme) => {
    expect(defaultThemeId('language', code, 'japan')).toBe(theme);
  });
  it('a topic island keeps the theme of the island that is open', () => {
    expect(defaultThemeId('topic', 'ja', 'mediterranean')).toBe('mediterranean');
  });
  it('an unlisted language keeps the active theme', () => {
    expect(defaultThemeId('language', 'ru', 'german')).toBe('german');
  });
});

describe('theme after a change in the form', () => {
  it('follows the language until the theme picker was touched', () => {
    expect(themeAfterChange(false, 'japan', 'language', 'es', 'german')).toBe('mediterranean');
    expect(themeAfterChange(true, 'german', 'language', 'es', 'german')).toBe('german');
    expect(themeAfterChange(false, 'japan', 'topic', 'es', 'german')).toBe('german');
  });
});
