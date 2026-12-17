import { FACADE_SLOTS } from '../town/facadeSlots';
import type { StairsDef, TerraceDef, TerrainDef } from '../terrain/spec';
import { GERMAN_LAYOUT } from './german';
import type { AttachRule, DoorRule, HousePools, LaneDef, SpecialDef, TownLayout } from './types';

/**
 * Mediterranean cliff-side fishing town. Data only. The player lands on the harbor promenade (y = 0, east, the same pier as the other
 * islands) and climbs four flights of stone stairs (+1.8 m each) in a zig-zag up to the library forecourt at y = 7.2.
 *
 * Route: promenade T0 --F1 west--> T1 (lane runs west) --F2 north--> T2 (lane runs east, the piazza lies at its east end)
 *        --F3 north--> T3 (lane runs west) --F4 west--> T4, the library forecourt, with the library at its west end.
 * Side branches: the hidden lemon garden behind the passage house on T1, the piazza on T2 and the lookout on T3.
 * The hill behind the library is a steep, unwalkable rock face dressed with cliff chunks; the other edges close with walls and parapets.
 */
export const MED_HOUSES: HousePools = {
  detached: ['house_med_a', 'house_med_b', 'house_med_c', 'house_med_d', 'house_med_e', 'house_med_f'],
  rowBases: ['house_med_a', 'house_med_b', 'house_med_c', 'house_med_d', 'house_med_e', 'house_med_f', 'house_cottage', 'house_arch'],
  fillers: ['garden_wall_low', 'picket_fence_section', 'parapet_wall_section'],
  skirt: 1.6,
  walls: { low: 'terrace_wall_section', tall: 'terrace_wall_tall' },
  lamp: 'lamp_post_med',
  wallVariants: 8,
  shoreRocks: { kits: ['cliff_chunk_c', 'cliff_chunk_d'], scale: [0.4, 1] },
  groundMode: 'min-ends',
};

const LEVEL = [0, 1.8, 3.6, 5.4, 7.2] as const;
const flight = (id: string, x: number, z: number, dirDeg: number, k: number): StairsDef =>
  ({ id, x, z, dirDeg, width: 3, steps: 10, y0: LEVEL[k], y1: LEVEL[k + 1], kit: 'med_stairs_m' });
const rect = (id: string, y: number, x: number, z: number, hx: number, hz: number, extra: Partial<TerraceDef> = {}): TerraceDef =>
  ({ id, y, shape: { rect: { x, z, hx, hz } }, walls: true, ...extra });

export const MED_TERRAIN: TerrainDef = {
  baseY: 0,
  hills: [
    { x: -30, z: -30, h: 5, rx: 55, rz: 60 }, // the hillside the whole town climbs
    { x: -46, z: -29.5, h: 24, rx: 9, rz: 15 }, // the steep rock face behind the library: unwalkable
  ],
  terraces: [
    { id: 't0', y: LEVEL[0], shape: { rect: { x: 38, z: 12, hx: 12, hz: 10 } }, edge: 'slope', slope: 2 },
    rect('pier', 0, 52, 12, 7, 3, { edge: 'slope', slope: 2, walls: false }), // keeps the ground under the pier at deck level
    rect('t1', LEVEL[1], 13, 12.5, 10, 9),
    rect('t2', LEVEL[2], 12.5, -8.5, 16.5, 9),
    rect('piazza', LEVEL[2], 38.5, -12.5, 9.5, 13), // the church square, level with T2
    rect('t3', LEVEL[3], 11, -29.5, 17, 9),
    rect('lookout', LEVEL[3], 12, -43, 6, 7), // the lookout, level with T3
    rect('t4', LEVEL[4], -21.5, -29.5, 12.5, 9),
    rect('garden', LEVEL[1], 13, 27.5, 6, 4), // the hidden lemon garden behind the passage house, level with T1
    rect('link_garden', LEVEL[1], 13, 22.5, 2, 1),
  ],
  stairs: [
    flight('f1', 26, 12, 180, 0), flight('f2', 6, 3.5, 270, 1), flight('f3', 22, -17.5, 270, 2), flight('f4', -6, -29.5, 180, 3),
  ],
};

const lane = (id: string, points: [number, number][], width = 4.2): LaneDef => ({ id, points, width });
const SPECIALS: SpecialDef[] = [
  { kit: 'entrance_med', x: -27, z: -29.5, rotDeg: 90, tag: 'library', snap: 'terrace' },
  { kit: 'house_passage_h', x: 13, z: 17.5, rotDeg: 180, tag: 'passage', snap: 'terrace' },
  { kit: 'church_dome', x: 38.5, z: -17.5, rotDeg: 0, tag: 'landmark', snap: 'terrace' },
  { kit: 'lookout_pergola', x: 12, z: -45, rotDeg: 180, tag: 'landmark', snap: 'terrace' },
  ...GERMAN_LAYOUT.specials.filter((s) => s.tag === 'pier' || s.tag === 'rail').map((s) => (s.tag === 'rail' ? { ...s, y: 0 } : { ...s })),
  { kit: 'gozzo_a', x: 52.4, z: 5.2, rotDeg: 80, tag: 'boat', y: -0.3 },
  { kit: 'gozzo_c', x: 52.8, z: 8.6, rotDeg: 96, tag: 'boat', y: -0.3 },
  { kit: 'gozzo_b', x: 53, z: 19, rotDeg: 100, tag: 'boat', y: -0.3 },
];

const doorRules: DoorRule[] = [
  { kit: 'flower_pot_big', chance: 0.5, x: [-2.8, -1.9], out: 0.6 },
  { kit: 'herb_planter', chance: 0.4, x: [1.4, 2.3], out: 0.35 },
  { kit: 'lemon_tree_pot', chance: 0.3, x: [-0.9, 0.9], out: 0.6, minWidth: 6 },
  { kit: 'amphora_big', chance: 0.25, x: [2.3, 3], out: 0.6, minWidth: 6.5 },
];
const attachRules: AttachRule[] = [
  // hung at the mounting slots of the house model (FACADE_SLOTS), so they never meet the pergolas and porches of the med houses
  { kit: 'balcony_iron_wide', chance: 0.3, slot: 'balcony', x: 0, y: 0 },
  { kit: 'balcony_iron_small', chance: 0.8, slot: 'balcony', x: 0, y: 0 },
  { kit: 'awning_striped', chance: 0.45, slot: 'awning', x: 0, y: 0 },
  { kit: 'awning_white', chance: 0.3, slot: 'awning', x: 0, y: 0 },
  { kit: 'wall_lantern_ornate', chance: 1, slot: 'lantern', x: 0, y: 0 },
  { kit: 'hanging_sign_iron', chance: 0.9, slot: 'sign', x: 0, y: 0 },
  { kit: 'seahorse_plaque', chance: 0.8, slot: 'plaque', x: 0, y: 0 },
  { kit: 'shrine_niche', chance: 0.12, x: [-2.6, -2], y: 1.3 },
];

export const MED_LAYOUT: TownLayout = {
  seed: 51277,
  kitSet: 'med',
  decorOverlap: true,
  edgeRule: true,
  facadeSlots: FACADE_SLOTS,
  houses: MED_HOUSES,
  canopy: false,
  spawn: { x: 38, z: 12 },
  island: GERMAN_LAYOUT.island,
  plaza: { id: 'plaza', x: 40, z: 12, r: 0.1 },
  forecourts: [
    { id: 'quay', x: 46, z: 12, r: 5 },
    { id: 'forecourt', x: -16, z: -29.5, r: 3.5 },
    { id: 'piazza', x: 38.5, z: -8, r: 4.5 },
    { id: 'lookout', x: 12, z: -43, r: 3 },
    { id: 'garden', x: 13, z: 27.5, r: 3 },
  ],
  lanes: [
    lane('main', [[46, 12], [34, 12], [24, 12], [14, 12], [9, 11.6], [6.4, 9.6], [6, 6], [6, 0], [6, -5], [8.6, -8.6], [13, -9.5], [18, -9.5], [21.2, -11], [22, -14], [22, -18], [22, -24], [19.5, -28.4], [15, -29.5], [8, -29.5], [0, -29.5], [-6, -29.5], [-12, -29.5], [-17, -29.5]]),
    lane('piazza', [[22, -9.5], [30, -9.5], [38, -9.5]], 4.2),
    lane('lookout', [[12, -29.5], [12, -36], [12, -42]], 3.2),
    lane('garden', [[13, 12], [13, 16], [13, 22], [13, 27]], 3.2),
  ],
  specials: SPECIALS,
  scatter: [
    // harbor promenade: bollards, crates, pots, a stall pair with bunting, cafe and parasol, the wall fountain
    { kit: 'bollard', x: 46.1, z: 10.45, rotDeg: 0 }, { kit: 'bollard', x: 46.1, z: 13.55, rotDeg: 0 },
    { kit: 'fish_crate_stack', x: 43.8, z: 3.4, rotDeg: 10 }, { kit: 'fish_crate_stack', x: 43.5, z: 20.6, rotDeg: 170 },
    { kit: 'flower_pot_big', x: 45.3, z: 3.4, rotDeg: 0 }, { kit: 'flower_pot_big', x: 45.3, z: 20.6, rotDeg: 0 },
    { kit: 'fruit_stand', x: 45, z: 5, rotDeg: 270 }, { kit: 'fruit_stand', x: 45, z: 9, rotDeg: 270 }, { kit: 'bunting_string', x: 45, z: 7, rotDeg: 90, y: 3.3 },
    { kit: 'cafe_table_umbrella', x: 44.6, z: 16.2, rotDeg: 0 }, { kit: 'parasol_big', x: 44.6, z: 19, rotDeg: 0 },
    { kit: 'garden_wall_low', x: 36, z: 2.6, rotDeg: 0 }, { kit: 'garden_wall_low', x: 38, z: 2.6, rotDeg: 0 }, { kit: 'fountain_wall', x: 37, z: 3.35, rotDeg: 0 },
    // library forecourt
    { kit: 'cypress_tall', x: -13, z: -36, rotDeg: 0 }, { kit: 'cypress_tall', x: -13, z: -23, rotDeg: 40 },
    { kit: 'lemon_tree_pot', x: -21, z: -34.8, rotDeg: 0 }, { kit: 'lemon_tree_pot', x: -21, z: -24.2, rotDeg: 0 }, { kit: 'lemon_tree_pot', x: -21.2, z: -32.5, rotDeg: 0 },
    { kit: 'lamp_post_med', x: -18, z: -33, rotDeg: 0 }, { kit: 'lamp_post_med', x: -18, z: -26, rotDeg: 0 },
    { kit: 'bench_stone', x: -15, z: -34, rotDeg: 270 }, { kit: 'bench_stone', x: -15, z: -25, rotDeg: 270 },
    // piazza: wall fountain at the church, cafe, olive trees, benches
    { kit: 'fountain_wall', x: 38.5, z: -12.55, rotDeg: 0 },
    { kit: 'cafe_table_umbrella', x: 36.5, z: -3.2, rotDeg: 30 }, { kit: 'cafe_table_umbrella', x: 44, z: -3.5, rotDeg: 0 },
    { kit: 'olive_tree', x: 45, z: -14.5, rotDeg: 200 },
    { kit: 'bench_stone', x: 42.5, z: -12.8, rotDeg: 0 }, { kit: 'bench_stone', x: 46.3, z: -7, rotDeg: 270 },
    { kit: 'lamp_post_med', x: 44, z: -7, rotDeg: 0 },
    // lookout facing the sea: parapet along the north edge, bench, a pine
    ...[7, 9, 11, 13, 15, 17].map((x): SpecialDef => ({ kit: 'parapet_wall_section', x, z: -48.4, rotDeg: 0, fit: 'shrink' })),
    { kit: 'bench_stone', x: 7.3, z: -43, rotDeg: 90 }, { kit: 'bench_stone', x: 16.7, z: -44.5, rotDeg: 270 },
    { kit: 'umbrella_pine', x: 7.5, z: -41, rotDeg: 0 }, { kit: 'lamp_post_med', x: 16.4, z: -42, rotDeg: 0 },
    // the hidden lemon garden
    { kit: 'bougainvillea_arch', x: 13, z: 23.4, rotDeg: 0 },
    { kit: 'olive_tree', x: 10, z: 28.5, rotDeg: 20 }, { kit: 'lemon_tree_pot', x: 16.2, z: 30, rotDeg: 0 },
    { kit: 'herb_planter', x: 9.4, z: 29, rotDeg: 90 }, { kit: 'bench_stone', x: 13, z: 30.5, rotDeg: 0 }, { kit: 'amphora_big', x: 16.4, z: 27.6, rotDeg: 0 },
    // the lane arches and the steep cliff behind the library
    { kit: 'bougainvillea_arch', x: 2, z: -29.5, rotDeg: 90 },
    { kit: 'cliff_chunk_a', x: -41, z: -29.5, rotDeg: 10, scale: [0.7, 1] }, { kit: 'cliff_chunk_b', x: -40, z: -22, rotDeg: 70, scale: [0.6, 1] }, { kit: 'cliff_chunk_b', x: -40, z: -37, rotDeg: 250, scale: [0.6, 1] },
    { kit: 'cliff_chunk_d', x: -44, z: -17, rotDeg: 200, scale: [0.5, 1] }, { kit: 'cliff_chunk_d', x: -44, z: -42, rotDeg: 90, scale: [0.5, 1] },
    // sea stacks off the north and south coasts
    { kit: 'sea_stack', x: -20, z: -60, rotDeg: 0, scale: [0.6, 1], force: true }, { kit: 'sea_stack', x: 18, z: -62, rotDeg: 90, scale: [0.6, 1], force: true },
    { kit: 'sea_stack', x: 34, z: -60.5, rotDeg: 200, scale: [0.6, 1], force: true }, { kit: 'sea_stack', x: -30, z: 52, rotDeg: 40, scale: [0.6, 1], force: true },
    { kit: 'sea_stack', x: 20, z: 53, rotDeg: 140, scale: [0.6, 1], force: true },
    // a clump of bushes on the slope below T1 (bougainvillea and oleander only, set 0.1 m into the ground)
    { kit: 'bougainvillea_bush', x: 28, z: 26, rotDeg: 0, sink: 0.1 }, { kit: 'oleander_bush', x: 30, z: 27.2, rotDeg: 40, sink: 0.1 }, { kit: 'oleander_bush', x: 34.5, z: 27, rotDeg: 70, sink: 0.1 },
  ],
  reserve: GERMAN_LAYOUT.reserve,
  walkable: GERMAN_LAYOUT.walkable,
  mustReach: [
    { id: 'quay', x: 52, z: 12 }, { id: 'promenade', x: 38, z: 12 }, { id: 't1', x: 15, z: 12 }, { id: 't2', x: 6, z: -4 },
    { id: 'piazza', x: 38.5, z: -4 }, { id: 't3', x: 8, z: -29.5 }, { id: 'lookout', x: 12, z: -42 }, { id: 'lookout_rail', x: 7.5, z: -47 }, { id: 'garden', x: 13, z: 27.5 },
  ],
  meadow: { trees: 45, bushes: 45, treeKits: ['olive_tree', 'umbrella_pine', 'cypress_tall'], bushKits: ['oleander_bush', 'agave_cluster', 'prickly_pear', 'bougainvillea_bush'] },
  edgeTrees: ['cypress_tall', 'olive_tree', 'umbrella_pine'],
  lampSpacing: 12,
  doorRules, attachRules,
  lineRules: {
    strings: [
      { lane: 'main', every: 13, from: 6, kit: 'bunting_string', len: 4, y: 4.4 },
      { lane: 'main', every: 13, from: 12.5, kit: 'laundry_line', len: 3, y: 4 },
    ],
    trees: [{ lane: 'main', every: 18, kit: 'cypress_tall', from: 9 }],
    ivyChance: 0.45,
    wallPanel: 'bougainvillea_panel',
    panelMode: 'flush',
    slopeBushes: { kits: ['bougainvillea_bush', 'oleander_bush'], clump: [2, 3] },
  },
  terrain: MED_TERRAIN,
  waterY: -0.35,
};
