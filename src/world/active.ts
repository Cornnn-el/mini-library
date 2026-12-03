import { KIT_SCALE, SAFE_BOUNDS, BOUNDS } from '../config';
import { COLLIDERS, DOOR, EXIT_SPAWN } from './layout';
import { CollisionWorld } from './town/collide';
import type { Town } from './town/generate';
import { makeObb } from './town/obb';

/** What the player, camera and HUD need to know about whichever world is on screen. Mutated in place, never replaced. */
export interface Active {
  kind: 'town' | 'street';
  world: CollisionWorld;
  door: { x: number; z: number };
  exit: { x: number; z: number; yaw: number };
  spawn: { x: number; z: number; yaw: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  town: Town | null;
}

/** The original straight street: AABBs turned into boxes, with the old rectangle clamp as its boundary. */
export function streetActive(): Active {
  const world = new CollisionWorld(4);
  for (const c of COLLIDERS) {
    world.add(makeObb({ cx: 0, cy: 3, cz: 0, sx: c.hx * 2, sy: 6, sz: c.hz * 2 }, { x: c.x, y: 0, z: c.z, rotY: 0, scale: 1 }));
  }
  return {
    kind: 'street', world, door: { ...DOOR }, exit: { x: EXIT_SPAWN.x, z: EXIT_SPAWN.z, yaw: 0 },
    spawn: { x: 0, z: 12, yaw: 0 }, bounds: { ...BOUNDS }, town: null,
  };
}

export function townActive(t: Town): Active {
  const b = SAFE_BOUNDS * KIT_SCALE;
  return {
    kind: 'town', world: t.world, door: t.door, exit: t.exit, spawn: t.spawn,
    bounds: { minX: -b, maxX: b, minZ: -b, maxZ: b }, town: t,
  };
}

export const active: Active = streetActive();
export const setActive = (a: Active) => Object.assign(active, a);
