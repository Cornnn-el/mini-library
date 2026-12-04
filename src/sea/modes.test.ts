import { describe, expect, it } from 'vitest';
import { startState, transition } from './modes';

describe('mode state machine', () => {
  it('a reload always starts in the town, at the start point', () => {
    expect(startState()).toEqual({ mode: 'world', scene: 'town', spawn: 'start' });
  });
  it('world -> sea -> world (set sail, then dock onto the pier)', () => {
    const a = transition('world', 'setSail');
    expect(a).toEqual({ ok: true, mode: 'sea', scene: 'sea', spawn: 'start' });
    const b = transition('sea', 'dock');
    expect(b).toEqual({ ok: true, mode: 'world', scene: 'town', spawn: 'pier' });
  });
  it('fast travel goes from a town or the sea straight to a pier, never from the library', () => {
    expect(transition('world', 'fastTravel')).toMatchObject({ ok: true, mode: 'world', scene: 'town', spawn: 'pier' });
    expect(transition('sea', 'fastTravel')).toMatchObject({ ok: true, mode: 'world', scene: 'town', spawn: 'pier' });
    expect(transition('library', 'fastTravel').ok).toBe(false);
  });
  it('the library opens only from a town, and leaving it returns to the door', () => {
    expect(transition('world', 'enterLibrary')).toMatchObject({ ok: true, mode: 'library', scene: 'town' });
    expect(transition('sea', 'enterLibrary').ok).toBe(false);
    expect(transition('library', 'exitLibrary')).toMatchObject({ ok: true, mode: 'world', spawn: 'exit' });
    expect(transition('world', 'exitLibrary').ok).toBe(false);
  });
  it('sailing and docking are refused in the wrong place, and while a transition runs nothing starts', () => {
    expect(transition('world', 'dock').ok).toBe(false);
    expect(transition('sea', 'setSail').ok).toBe(false);
    expect(transition('library', 'setSail').ok).toBe(false);
    for (const e of ['enterLibrary', 'exitLibrary', 'setSail', 'dock', 'fastTravel'] as const) expect(transition('transition', e).ok).toBe(false);
  });
});
