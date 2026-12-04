/** The app's mode machine as pure data, so it can be tested without React or a canvas. */
export type Mode = 'world' | 'sea' | 'transition' | 'library';
/** Which 3D scene is loaded: one town (the open island's) or the sea. */
export type Scene = 'town' | 'sea';
/** Where the player appears when a town is entered: the start point, in front of the library door, or on the pier. */
export type SpawnKind = 'start' | 'exit' | 'pier';
export type ModeEvent = 'enterLibrary' | 'exitLibrary' | 'setSail' | 'dock' | 'fastTravel';

export type Transition =
  | { ok: false }
  | { ok: true; mode: Exclude<Mode, 'transition'>; scene: Scene; spawn: SpawnKind };

/** A reload (or a first visit) always begins in the open island's town at its start point. */
export const startState = () => ({ mode: 'world' as const, scene: 'town' as const, spawn: 'start' as const });

const NO: Transition = { ok: false };

/**
 * Where an event leads from a given mode. `spawn` says where the player appears after a town loads;
 * for 'setSail' the boat position is set by the sea scene, so 'start' only means "no town spawn".
 */
export function transition(from: Mode, event: ModeEvent): Transition {
  switch (event) {
    case 'enterLibrary': return from === 'world' ? { ok: true, mode: 'library', scene: 'town', spawn: 'start' } : NO;
    case 'exitLibrary': return from === 'library' ? { ok: true, mode: 'world', scene: 'town', spawn: 'exit' } : NO;
    case 'setSail': return from === 'world' ? { ok: true, mode: 'sea', scene: 'sea', spawn: 'start' } : NO;
    case 'dock': return from === 'sea' ? { ok: true, mode: 'world', scene: 'town', spawn: 'pier' } : NO;
    case 'fastTravel': return from === 'world' || from === 'sea' ? { ok: true, mode: 'world', scene: 'town', spawn: 'pier' } : NO;
  }
}
