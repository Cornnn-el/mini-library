import type { StairsDef, TerrainDef } from '../terrain/spec';
import { GERMAN_LAYOUT } from './german';
import { ASIA_LAYOUT } from './asia';
import type { TownLayout } from './types';

/**
 * Dev/demo island for the terrain engine (open with ?layout=hilltest in a dev build). Same outline, pier and quay as the
 * German island so sailing and docking work, but the town climbs a hillside: four terraces joined by flights of ten
 * steps (1.8 m each) down to the quay at y = 0, a landing with a platform, a lookout terrace and a steep bank.
 */
const LEVELS = { t1: 7.2, t2: 5.4, t3: 3.6, t4: 1.8, quay: 0 } as const;
const flight = (id: string, bottomX: number, y0: number, y1: number): StairsDef => ({ id, x: bottomX, z: 12, dirDeg: 180, width: 3, steps: 10, y0, y1, kit: 'stone_stairs_m' });

export const HILLTEST_TERRAIN: TerrainDef = {
  baseY: 0,
  hills: [
    { x: -52, z: 10, h: 12, rx: 41, rz: 80 }, // the hillside the terraces are cut into
    { x: -14.5, z: -8, h: 9, rx: 8, rz: 6 }, // a hump behind the second terrace: its north edge is a steep bank
  ],
  laneProfiles: [
    { lane: 'lookout', shoulder: 2.5, points: [{ s: 0, y: LEVELS.t1 }, { s: 24, y: LEVELS.t1 }, { s: 44, y: 9 }] },
  ],
  terraces: [
    { id: 't1', y: LEVELS.t1, shape: { rect: { x: -37, z: 6, hx: 11, hz: 20 } }, walls: true },
    { id: 't2', y: LEVELS.t2, shape: { rect: { x: -14.5, z: 12, hx: 8, hz: 14 } }, edge: 'slope', slope: 1.8 },
    { id: 't3', y: LEVELS.t3, shape: { rect: { x: 5, z: 12, hx: 8, hz: 14 } } },
    { id: 't4', y: LEVELS.t4, shape: { rect: { x: 23.5, z: 12, hx: 7, hz: 10 } } },
    { id: 'quay', y: LEVELS.quay, shape: { rect: { x: 40.5, z: 12, hx: 6.5, hz: 10 } }, edge: 'slope', slope: 3 }, // the quay runs out into the shore
    { id: 'platform', y: LEVELS.t3 + 0.9, shape: { rect: { x: 4, z: 21, hx: 4, hz: 3 } } }, // pavilion-sized platform on the landing
    { id: 'lookout', y: 9, shape: { disc: { x: -30, z: -40, r: 5 } } },
  ],
  stairs: [
    flight('s1', -22.5, LEVELS.t2, LEVELS.t1), flight('s2', -3, LEVELS.t3, LEVELS.t2),
    flight('s3', 16.5, LEVELS.t4, LEVELS.t3), flight('s4', 34, LEVELS.quay, LEVELS.t4),
    { id: 'platform', x: 4, z: 16.3, dirDeg: 90, width: 3, steps: 5, y0: LEVELS.t3, y1: LEVELS.t3 + 0.9, kit: 'stone_stairs_s' },
  ],
};

export const HILLTEST_LAYOUT: TownLayout = {
  ...ASIA_LAYOUT,
  seed: 51210,
  spawn: { x: -38, z: 12 },
  plaza: { id: 'plaza', x: 5, z: 12, r: 0.1 }, // no plaza: the terraces are the squares
  forecourts: [],
  lanes: [
    { id: 'main', points: [[-40, 12], [-30, 12], [-5, 12], [20, 12], [42, 12]], width: 4.4 },
    { id: 'lookout', points: [[-30, 9], [-30, -14], [-30, -30], [-30, -38]], width: 3 },
  ],
  specials: [
    { kit: 'entrance_asia', x: -42, z: -8, rotDeg: 0, tag: 'library', snap: 'terrace' },
    ...GERMAN_LAYOUT.specials.filter((s) => s.tag === 'pier' || s.tag === 'rail' || s.tag === 'boat'),
  ],
  scatter: [
    { kit: 'bollard', x: 46.1, z: 9.9, rotDeg: 0 }, { kit: 'bollard', x: 46.1, z: 14.1, rotDeg: 0 },
    { kit: 'bench_iron', x: -43, z: 15.5, rotDeg: 90 }, { kit: 'stone_lantern', x: -32.5, z: 7, rotDeg: 0 },
    { kit: 'barrel', x: 27, z: 5, rotDeg: 0 }, { kit: 'crate_stack', x: 44, z: 17, rotDeg: 15 },
  ],
  reserve: [...GERMAN_LAYOUT.reserve, { x: 4, z: 19.5, hx: 4.2, hz: 5.3 }], // keeps houses off the platform and its steps
  walkable: GERMAN_LAYOUT.walkable,
  mustReach: [
    { id: 'quay', x: 52, z: 12 }, { id: 't1', x: -33, z: 12 }, { id: 't2', x: -14.5, z: 12 }, { id: 't3', x: 5, z: 12 },
    { id: 't4', x: 23.5, z: 12 }, { id: 'platform', x: 4, z: 21 }, { id: 'lookout', x: -30, z: -40 },
  ],
  meadow: { trees: 0, bushes: 0 },
  lineRules: undefined,
  canopy: false,
  terrain: HILLTEST_TERRAIN,
};
