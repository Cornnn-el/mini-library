import { KIT_SCALE, SAFE_BOUNDS, BOUNDS } from '../config';
import { COLLIDERS, DOOR, EXIT_SPAWN } from './layout';
import { CollisionWorld } from './town/collide';
import type { Town } from './town/generate';
import { makeObb } from './town/obb';
import { FLAT_TERRAIN } from './terrain/heightmodel';
import type { Terrain } from './terrain/spec';

/** What the player, camera and HUD need to know about whichever world is on screen. Mutated in place, never replaced. */
export interface Active {
  kind: 'town' | 'street' | 'none';
  world: CollisionWorld;
  door: { x: number; z: number };
  exit: { x: number; z: number; yaw: number };
  spawn: { x: number; z: number; yaw: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  town: Town | null;
  /** Ground height model; the shared flat one (y = 0) for the street, the sea and flat towns. */
  terrain: Terrain;
}

/** The original straight street: AABBs turned into boxes, with the old rectangle clamp as its boundary. */
export function streetActive(): Active {
  const world = new CollisionWorld(4);
  for (const c of COLLIDERS) {
    world.add(makeObb({ cx: 0, cy: 3, cz: 0, sx: c.hx * 2, sy: 6, sz: c.hz * 2 }, { x: c.x, y: 0, z: c.z, rotY: 0, scale: 1 }));
  }
  return {
    kind: 'street', world, door: { ...DOOR }, exit: { x: EXIT_SPAWN.x, z: EXIT_SPAWN.z, yaw: 0 },
    spawn: { x: 0, z: 12, yaw: 0 }, bounds: { ...BOUNDS }, town: null, terrain: FLAT_TERRAIN,
  };
}

export function townActive(t: Town): Active {
  const b = SAFE_BOUNDS * KIT_SCALE;
  return {
    kind: 'town', world: t.world, door: t.door, exit: t.exit, spawn: t.spawn,
    bounds: { minX: -b, maxX: b, minZ: -b, maxZ: b }, town: t, terrain: t.terrain,
  };
}

/** Nothing loaded (at sea, or while a town is being swapped): no colliders, no door, no town data kept alive. */
export function emptyActive(): Active {
  return {
    kind: 'none', world: new CollisionWorld(4), door: { x: 1e6, z: 1e6 }, exit: { x: 0, z: 0, yaw: 0 },
    spawn: { x: 0, z: 0, yaw: 0 }, bounds: { minX: -1e6, maxX: 1e6, minZ: -1e6, maxZ: 1e6 }, town: null, terrain: FLAT_TERRAIN,
  };
}

export const active: Active = streetActive();
export const setActive = (a: Active) => Object.assign(active, a);
