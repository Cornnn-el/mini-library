import { SEA_LEVEL, SHORE_BAND } from '../../config';
import type { Obb } from '../town/obb';
import type { Terrain } from './spec';

/** The ground under a house with a stone skirt of depth `skirt` must stay within [y - skirt + SKIRT_BOTTOM_TOL, y + SKIRT_TOP_TOL] (y = door-sill level). */
export const SKIRT_TOP_TOL = 0.05;
export const SKIRT_BOTTOM_TOL = 0.1;

/** Is the ground under one footprint box (corners, edge midpoints, center) inside the skirt window, with no stairs and no water? */
export function skirtCovers(terrain: Terrain, o: Obb, y: number, skirt: number): boolean {
    const pts: [number, number][] = [[0, 0]];
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) if (sx || sz) pts.push([sx, sz]);
    for (const [sx, sz] of pts) {
        const x = o.cx + sx * o.hx * o.cos + sz * o.hz * o.sin, z = o.cz - sx * o.hx * o.sin + sz * o.hz * o.cos;
        if (terrain.onStairs(x, z)) return false;
        const g = terrain.groundHeight(x, z);
        if (g > y + SKIRT_TOP_TOL || g < y - skirt + SKIRT_BOTTOM_TOL || g < SEA_LEVEL + SHORE_BAND) return false;
    }
    return true;
}
