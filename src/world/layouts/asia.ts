import type { StairsDef, TerraceDef, TerrainDef } from '../terrain/spec';
import { GERMAN_LAYOUT } from './german';
import type { DoorRule, AttachRule, HousePools, LaneDef, SpecialDef, TownLayout } from './types';

/**
 * East Asian hillside old town. Data only. The player lands at the harbor (y = 0, east, the same pier as the German island)
 * and climbs four flights of stone stairs (+1.8 m each) west and north-west up the hill to the library forecourt at y = 7.2.
 *
 * Route: quay T0 --F1 west--> T1 (lane runs west) --F2 north--> T2 (lane runs north) --F3 west--> T3 (lane runs west, then north)
 *        --F4 north--> T4, the library forecourt. Side branches: an alley east on T2 to a landing with the watch pavilion,
 *        a lookout on T3 facing the sea, and the hidden garden behind the passage house on T1.
 */
export const ASIA_HOUSES: HousePools = {
  detached: ['house_wood_a', 'house_wood_b', 'house_brick_c', 'house_shop_d', 'house_cottage_e', 'house_stone_f'],
  rowBases: ['house_wood_a', 'house_wood_b', 'house_brick_c', 'house_shop_d', 'house_cottage_e', 'house_stone_f', 'house_cottage', 'house_arch'],
  fillers: ['stone_wall_low', 'fence_slats', 'fence_bamboo'],
  skirt: 1.6,
};

const LEVEL = [0, 1.8, 3.6, 5.4, 7.2] as const;
const flight = (id: string, x: number, z: number, dirDeg: number, k: number): StairsDef =>
  ({ id, x, z, dirDeg, width: 3, steps: 10, y0: LEVEL[k], y1: LEVEL[k + 1], kit: 'stone_stairs_m' });
const rect = (id: string, y: number, x: number, z: number, hx: number, hz: number, extra: Partial<TerraceDef> = {}): TerraceDef =>
  ({ id, y, shape: { rect: { x, z, hx, hz } }, walls: true, ...extra });

export const ASIA_TERRAIN: TerrainDef = {
  baseY: 0,
  hills: [
    { x: -30, z: -30, h: 9, rx: 55, rz: 60 }, // the hillside the whole town climbs
    { x: -18, z: -50, h: 16, rx: 7, rz: 6 }, // steep slope behind the library: unwalkable
  ],
  terraces: [
    { id: 't0', y: LEVEL[0], shape: { rect: { x: 38, z: 12, hx: 12, hz: 10 } }, edge: 'slope', slope: 2 },
    rect('pier', 0, 52, 12, 7, 3, { edge: 'slope', slope: 2, walls: false }), // keeps the ground under the pier at deck level
    rect('t1', LEVEL[1], 13, 12.5, 10, 9),
    rect('t2', LEVEL[2], 6, -8.5, 9, 9),
    rect('t3', LEVEL[3], -14, -14, 9, 9),
    rect('t4', LEVEL[4], -18, -33.5, 10, 8),
    rect('landing', LEVEL[2], 26, -8.5, 7, 7), // the watch-pavilion landing, level with T2
    rect('lookout', LEVEL[3], -15, 2, 6, 3), // the lookout, level with T3
    rect('garden', LEVEL[1], 13, 27.5, 6, 4), // the hidden garden behind the passage house, level with T1
    // short links across the gap to the side branches, level with both ends
    rect('link_alley', LEVEL[2], 17, -7.5, 2, 2),
    rect('link_lookout', LEVEL[3], -13, -3, 2, 2),
    rect('link_garden', LEVEL[1], 13, 22.5, 2, 1),
  ],
  stairs: [
    flight('f1', 26, 12, 180, 0), flight('f2', 6, 3.5, 270, 1), flight('f3', -2.5, -14, 180, 2), flight('f4', -18, -22.5, 270, 3),
  ],
};

const lane = (id: string, points: [number, number][], width = 4.4): LaneDef => ({ id, points, width });
const SPECIALS: SpecialDef[] = [
  { kit: 'entrance_asia', x: -18, z: -37, rotDeg: 0, tag: 'library', snap: 'terrace' },
  { kit: 'house_passage_h', x: 13, z: 17.5, rotDeg: 180, tag: 'passage', snap: 'terrace' },
  { kit: 'watch_pavilion', x: 26, z: -8.5, rotDeg: 270, tag: 'landmark', snap: 'terrace' },
  ...GERMAN_LAYOUT.specials.filter((s) => s.tag === 'pier' || s.tag === 'rail').map((s) => (s.tag === 'rail' ? { ...s, y: 0 } : { ...s })),
  { kit: 'fishing_boat_small', x: 52, z: 5.5, rotDeg: 80, tag: 'boat', y: -0.3 },
  { kit: 'fishing_boat_small', x: 53, z: 19, rotDeg: 100, tag: 'boat', y: -0.3 },
];

const doorRules: DoorRule[] = [
  { kit: 'bonsai_pot', chance: 0.4, x: [-2.6, -1.6], out: 0.55 },
  { kit: 'potted_plant_a', chance: 0.4, x: [1.6, 2.6], out: 0.5 },
  { kit: 'potted_plant_b', chance: 0.3, x: [-0.9, 0.9], out: 0.5, minWidth: 6 },
  { kit: 'hydrangea_bush', chance: 0.3, x: [2.4, 3.0], out: 0.7, minWidth: 6.5 },
  { kit: 'fern_cluster', chance: 0.3, x: [-3.0, -2.4], out: 0.6, minWidth: 6.5 },
  { kit: 'mailbox', chance: 0.12, x: [1.2, 1.8], out: 0.4 },
];
const attachRules: AttachRule[] = [
  { kit: 'paper_lantern_hanging', chance: 0.5, x: [-2.2, 2.2], y: 2.9 },
  { kit: 'noren_curtain', chance: 1, x: 0, y: 2.3, only: 'shop' },
  { kit: 'shop_awning_green', chance: 0.9, x: 0, y: 3.0, only: 'shop' },
  { kit: 'ac_unit', chance: 0.25, x: [-2.4, -1.8], y: 4.6 },
  { kit: 'wall_lamp_small', chance: 0.35, x: [1.4, 1.8], y: 2.5 },
  { kit: 'sign_board_a', chance: 0.2, x: [-2.6, -2.2], y: 1.2, only: 'shop' },
];

export const ASIA_LAYOUT: TownLayout = {
  seed: 88301,
  kitSet: 'asia',
  houses: ASIA_HOUSES,
  canopy: true,
  spawn: { x: 34, z: 12 },
  island: GERMAN_LAYOUT.island,
  plaza: { id: 'plaza', x: 36, z: 12, r: 0.1 },
  forecourts: [
    { id: 'quay', x: 36, z: 12, r: 6 },
    { id: 'forecourt', x: -18, z: -28.5, r: 3.5 },
    { id: 'landing', x: 26, z: -8.5, r: 4 },
    { id: 'lookout', x: -15, z: 2, r: 2.5 },
    { id: 'garden', x: 13, z: 27.5, r: 3 },
  ],
  lanes: [
    lane('main', [[40, 12], [30, 12], [24, 12], [14, 12], [9, 11.6], [6.4, 9.6], [6, 6], [6, 0], [6, -6], [6, -11.4], [4.4, -13.6], [0, -14], [-6, -14], [-12, -14], [-16.2, -15], [-18, -18], [-18, -24], [-18, -30]]),
    lane('alley', [[6, -7.5], [14, -7.5], [22, -7.5]], 3.2),
    lane('lookout', [[-13, -14], [-13, -8], [-13, 0]], 3.2),
    lane('garden', [[13, 12], [13, 16], [13, 22], [13, 27]], 3.2),
  ],
  specials: SPECIALS,
  scatter: [
    // quay
    { kit: 'bollard', x: 46.1, z: 10.45, rotDeg: 0 }, { kit: 'bollard', x: 46.1, z: 13.55, rotDeg: 0 },
    { kit: 'barrel', x: 44.4, z: 8.2, rotDeg: 0 }, { kit: 'crate_stack', x: 44.6, z: 16.6, rotDeg: 15 },
    { kit: 'barrel', x: 43.2, z: 16.9, rotDeg: 0 },
    { kit: 'vending_machine', x: 41.2, z: 5.4, rotDeg: 200 }, { kit: 'mailbox', x: 41, z: 19, rotDeg: 160 },
    { kit: 'utility_pole', x: 39.6, z: 16, rotDeg: 0, tag: 'pole' }, { kit: 'bench_iron', x: 33, z: 17.6, rotDeg: 180 },
    // library forecourt
    { kit: 'stone_lantern', x: -22.6, z: -29, rotDeg: 0 }, { kit: 'stone_lantern', x: -13.4, z: -29, rotDeg: 0 },
    { kit: 'tree_pine_niwaki', x: -26, z: -32.5, rotDeg: 40 }, { kit: 'tree_pine_niwaki', x: -10, z: -32.5, rotDeg: 200 },
    { kit: 'bench_iron', x: -22, z: -31.6, rotDeg: 0 },
    // watch pavilion landing
    { kit: 'bench_iron', x: 22, z: -4.5, rotDeg: 0 }, { kit: 'stone_lantern', x: 22.3, z: -12.5, rotDeg: 0 },
    // lookout
    { kit: 'balustrade_section', x: -17, z: 4.5, rotDeg: 0 }, { kit: 'balustrade_section', x: -15, z: 4.5, rotDeg: 0 }, { kit: 'balustrade_section', x: -13, z: 4.5, rotDeg: 0 },
    { kit: 'bench_iron', x: -19.5, z: 2, rotDeg: 90 }, { kit: 'torii_small', x: -15, z: 3, rotDeg: 0 },
    // the hidden garden
    { kit: 'tree_blossom', x: 10.5, z: 28, rotDeg: 20 }, { kit: 'bonsai_pot', x: 16.5, z: 25, rotDeg: 0 }, { kit: 'stone_lantern', x: 16.5, z: 28.5, rotDeg: 0 },
    { kit: 'bamboo_clump', x: 9, z: 25, rotDeg: 0 }, { kit: 'bamboo_clump', x: 17.2, z: 30.4, rotDeg: 0 }, { kit: 'bench_iron', x: 13, z: 30.4, rotDeg: 0 },
    { kit: 'fence_bamboo', x: 8.6, z: 27.5, rotDeg: 90 },
  ],
  reserve: GERMAN_LAYOUT.reserve,
  walkable: GERMAN_LAYOUT.walkable,
  mustReach: [
    { id: 'quay', x: 52, z: 12 }, { id: 't1', x: 15, z: 12 }, { id: 't2', x: 6, z: -4 }, { id: 't3', x: -12, z: -14 },
    { id: 'pavilion', x: 26, z: -3.5 }, { id: 'lookout', x: -15, z: 2 }, { id: 'garden', x: 13, z: 27.5 },
  ],
  meadow: { trees: 40, bushes: 30, treeKits: ['tree_maple', 'tree_pine_niwaki', 'tree_blossom'], bushKits: ['hydrangea_bush', 'fern_cluster'] },
  edgeTrees: ['tree_maple', 'tree_pine_niwaki'],
  lampSpacing: 16,
  doorRules, attachRules,
  lineRules: {
    poles: [{ lane: 'main', spacing: 10, side: 1, from: 4 }],
    strings: [{ lane: 'main', every: 12, from: 5 }],
    trees: [{ lane: 'main', every: 16, kit: 'tree_plane_tall', from: 8 }],
    ivyChance: 0.5,
  },
  terrain: ASIA_TERRAIN,
  waterY: -0.35,
};
