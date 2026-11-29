import { describe, expect, it } from 'vitest';
import { altChar, insertText } from './umlaut';

describe('insertText', () => {
  it('inserts at the caret', () => expect(insertText('Fuball', 2, 2, 'ß')).toEqual({ value: 'Fußball', caret: 3 }));
  it('replaces a selection', () => expect(insertText('Bax', 1, 2, 'ä')).toEqual({ value: 'Bäx', caret: 2 }));
});

describe('altChar', () => {
  it('maps Alt + a/o/u/s, uppercase with Shift', () => {
    expect(altChar('KeyA', false)).toBe('ä');
    expect(altChar('KeyO', true)).toBe('Ö');
    expect(altChar('KeyU', false)).toBe('ü');
    expect(altChar('KeyS', false)).toBe('ß');
    expect(altChar('KeyS', true)).toBe('ß');
  });
  it('ignores other keys', () => expect(altChar('KeyX', false)).toBeNull());
});
