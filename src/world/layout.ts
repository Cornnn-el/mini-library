import { BOUNDS } from '../config';
import type { Theme } from '../themes/themes';

// Single source of truth for the street: houses render from it, collision derives from it.
export interface HouseSpec {
  x: number; z: number; rotY: number;
  w: number; d: number; h: number;
  wall: number; roof: number;
}

export const WALLS = [0xf2c14e, 0x7fb89a, 0xd9c9a8, 0x9bb6d3, 0xe8a07a, 0xc8d98a];
const ROOF = 0x8a3b2e;
const ROW_Z = [8, 0.5, -7, -14.5];

export const HOUSES: HouseSpec[] = ROW_Z.flatMap((z, i) => [
  { x: -8, z, rotY: Math.PI / 2, w: 7, d: 6, h: 5 + (i % 2), wall: WALLS[i], roof: ROOF },
  { x: 8, z, rotY: -Math.PI / 2, w: 7, d: 6, h: 5 + ((i + 1) % 2), wall: WALLS[(i + 3) % 6], roof: ROOF },
]);

/** The same street in another theme's colors. Positions and sizes never change, so collision stays valid. */
export function themedHouses(theme: Theme): HouseSpec[] {
  return HOUSES.map((h) => ({ ...h, wall: theme.walls[Math.max(0, WALLS.indexOf(h.wall))], roof: theme.roof }));
}

export const LIBRARY: HouseSpec = {
  x: 0, z: -24, rotY: 0, w: 10, d: 8, h: 7, wall: 0xe3cf9e, roof: 0x2f6f76,
};

/** Center of the glowing spawn circle, in front of the library door. */
export const DOOR = { x: 0, z: LIBRARY.z + LIBRARY.d / 2 + 2.6 };
/** Where the player stands after leaving the library (just outside the circle). */
export const EXIT_SPAWN = { x: DOOR.x, z: DOOR.z + 2.4 };

export interface Box { x: number; z: number; hx: number; hz: number }

export const COLLIDERS: Box[] = [...HOUSES, LIBRARY].map((s) => {
  const turned = Math.abs(Math.sin(s.rotY)) > 0.5; // quarter-turned houses swap footprint axes
  return { x: s.x, z: s.z, hx: (turned ? s.d : s.w) / 2, hz: (turned ? s.w : s.d) / 2 };
});

export { BOUNDS };
