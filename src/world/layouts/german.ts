import type { TownLayout } from './types';

const deg = (r: number) => (r * 180) / Math.PI;
/** Point on a circle around (cx, cz); angle in degrees, 0 = east, 90 = south. */
const polar = (cx: number, cz: number, r: number, a: number): [number, number] => {
  const t = (a * Math.PI) / 180;
  return [cx + r * Math.cos(t), cz + r * Math.sin(t)];
};
/** Rotation (deg) that makes an object's front look at the circle centre. */
const faceCentre = (a: number) => deg(Math.atan2(-Math.cos((a * Math.PI) / 180), -Math.sin((a * Math.PI) / 180)));

const PLAZA = { id: 'plaza', x: 0, z: 0, r: 8 };
const FORECOURT = { id: 'forecourt', x: 7, z: -40.5, r: 4.5 };
const MARKET = { id: 'market', x: -36, z: -22, r: 5 };
const QUAY = { id: 'quay', x: 42.5, z: 12, r: 4 };

// West end: lane heads north-west, the passage house closes the market square and an orchard lies behind its arch.
const T = [-0.447, -0.894]; // lane direction at the west end
const P = [0.894, -0.447]; // its right-hand normal
const passage = [MARKET.x + T[0] * 8, MARKET.z + T[1] * 8] as const;
const orchard = (a: number, l: number): [number, number] => [passage[0] + T[0] * a + P[0] * l, passage[1] + T[1] * a + P[1] * l];

export const GERMAN_LAYOUT: TownLayout = {
  seed: 20260,
  spawn: { x: 0, z: 40 },
  island: [
    [-50, -56], [50, -56], [50, 2], [47, 2, 'quay'], [47, 22, 'quay'], [50, 22, 'quay'], [50, 48], [-50, 48],
  ],
  plaza: PLAZA,
  forecourts: [FORECOURT, MARKET, QUAY],
  lanes: [
    { id: 'entrance', points: [[0, 40], [0, 28], [-3, 16], [0, 8]], width: 4.4 },
    { id: 'north', points: [[0, -8], [0, -20], [5, -30], [7, -40]], width: 4.4 },
    { id: 'west', points: [[-8, 0], [-18, 2], [-28, -6], [-34, -18]], width: 4.4 },
    { id: 'east', points: [[8, 0], [18, -2], [30, 2], [40, 12]], width: 4.4 },
  ],
  specials: [
    { kit: 'entrance_german', x: 7, z: -49, rotDeg: 0, tag: 'library' },
    { kit: 'gate_tower', x: -5.4, z: 41, rotDeg: 90, tag: 'landmark' },
    { kit: 'fountain', x: PLAZA.x, z: PLAZA.z, rotDeg: 0, tag: 'plaza' },
    { kit: 'house_passage_h', x: passage[0], z: passage[1], rotDeg: deg(Math.atan2(-T[0], -T[1])), tag: 'passage' },
    // quay: pier over the water, rails along it and across its end
    { kit: 'pier_section', x: 48, z: 12, rotDeg: 90, tag: 'pier', y: -0.5 },
    { kit: 'pier_section', x: 50, z: 12, rotDeg: 90, tag: 'pier', y: -0.5 },
    { kit: 'pier_section', x: 52, z: 12, rotDeg: 90, tag: 'pier', y: -0.5 },
    { kit: 'pier_end', x: 54, z: 12, rotDeg: 90, tag: 'pier', y: -0.5 },
    { kit: 'iron_railing_section', x: 48, z: 11.1, rotDeg: 0, tag: 'rail' },
    { kit: 'iron_railing_section', x: 50, z: 11.1, rotDeg: 0, tag: 'rail' },
    { kit: 'iron_railing_section', x: 52, z: 11.1, rotDeg: 0, tag: 'rail' },
    { kit: 'iron_railing_section', x: 48, z: 12.9, rotDeg: 0, tag: 'rail' },
    { kit: 'iron_railing_section', x: 50, z: 12.9, rotDeg: 0, tag: 'rail' },
    { kit: 'iron_railing_section', x: 52, z: 12.9, rotDeg: 0, tag: 'rail' },
    { kit: 'iron_railing_section', x: 54.75, z: 12, rotDeg: 90, tag: 'rail' },
    { kit: 'iron_railing_section', x: 54, z: 11.1, rotDeg: 0, tag: 'rail' },
    { kit: 'iron_railing_section', x: 54, z: 12.9, rotDeg: 0, tag: 'rail' },
    { kit: 'rowboat', x: 51.5, z: 7.5, rotDeg: 80, tag: 'boat', y: -0.3 },
    { kit: 'rowboat', x: 53.5, z: 17, rotDeg: 100, tag: 'boat', y: -0.3 },
  ],
  scatter: [
    // plaza
    { kit: 'cafe_table', x: polar(0, 0, 5.4, 40)[0], z: polar(0, 0, 5.4, 40)[1], rotDeg: 0 },
    { kit: 'cafe_chair', x: polar(0, 0, 4.4, 36)[0], z: polar(0, 0, 4.4, 36)[1], rotDeg: faceCentre(36) + 180 },
    { kit: 'cafe_chair', x: polar(0, 0, 6.4, 44)[0], z: polar(0, 0, 6.4, 44)[1], rotDeg: faceCentre(44) },
    { kit: 'cafe_table', x: polar(0, 0, 5.4, 320)[0], z: polar(0, 0, 5.4, 320)[1], rotDeg: 0 },
    { kit: 'cafe_chair', x: polar(0, 0, 4.4, 316)[0], z: polar(0, 0, 4.4, 316)[1], rotDeg: faceCentre(316) + 180 },
    { kit: 'cafe_chair', x: polar(0, 0, 6.4, 324)[0], z: polar(0, 0, 6.4, 324)[1], rotDeg: faceCentre(324) },
    { kit: 'bench_iron', x: polar(0, 0, 6.6, 135)[0], z: polar(0, 0, 6.6, 135)[1], rotDeg: faceCentre(135) + 180 },
    { kit: 'lamp_post_ornate', x: polar(0, 0, 6.8, 225)[0], z: polar(0, 0, 6.8, 225)[1], rotDeg: 0 },
    // library forecourt
    { kit: 'bench_iron', x: 3.2, z: -43.4, rotDeg: 90 },
    { kit: 'lamp_post_ornate', x: 10.8, z: -42.8, rotDeg: 0 },
    { kit: 'planter_box', x: 4.4, z: -44.3, rotDeg: 0 },
    { kit: 'planter_box', x: 9.8, z: -44.3, rotDeg: 0 },
    // market square
    { kit: 'well', x: MARKET.x, z: MARKET.z, rotDeg: 0 },
    { kit: 'market_stall', x: MARKET.x + 3.6, z: MARKET.z + 0.4, rotDeg: -70 },
    { kit: 'cart', x: MARKET.x - 3.4, z: MARKET.z + 1.8, rotDeg: 40 },
    { kit: 'bench_iron', x: MARKET.x + 0.6, z: MARKET.z + 3.4, rotDeg: 10 },
    { kit: 'lamp_post_ornate', x: MARKET.x - 2.6, z: MARKET.z - 3.4, rotDeg: 0 },
    { kit: 'barrel', x: MARKET.x + 4.4, z: MARKET.z - 2.2, rotDeg: 0 },
    { kit: 'crate_stack', x: MARKET.x - 4.2, z: MARKET.z - 0.2, rotDeg: 30 },
    // orchard behind the passage arch
    ...([[6, -4.5], [6, 4.5], [8.5, -0.5], [9, 6], [10, -6], [12, 3], [12.5, -3.5], [13, 7], [14, -7], [14.5, 0.5]] as [number, number][]).map(
      ([a, l], i) => ({ kit: i % 3 === 2 ? 'tree_pine' : 'tree_round', x: orchard(a, l)[0], z: orchard(a, l)[1], rotDeg: i * 47 }),
    ),
    // quay
    { kit: 'bollard', x: 46.1, z: 10.45, rotDeg: 0 },
    { kit: 'bollard', x: 46.1, z: 13.55, rotDeg: 0 },
    { kit: 'lamp_post_ornate', x: 44.4, z: 8.6, rotDeg: 0 },
    { kit: 'bench_iron', x: 40.4, z: 15.8, rotDeg: 200 },
    { kit: 'crate_stack', x: 45.2, z: 16.4, rotDeg: 15 },
    { kit: 'barrel', x: 45.6, z: 7.9, rotDeg: 0 },
    // trees at lane bends
    { kit: 'tree_round', x: 8.5, z: 16, rotDeg: 20 },
    { kit: 'tree_pine', x: -9, z: 22, rotDeg: 70 },
    { kit: 'tree_round', x: 12, z: -30, rotDeg: 120 },
    { kit: 'tree_pine', x: -14, z: -6, rotDeg: 10 },
    { kit: 'tree_round', x: 24, z: 8, rotDeg: 200 },
    { kit: 'tree_pine', x: -4, z: 44, rotDeg: 0 },
    { kit: 'tree_round', x: 5, z: 44, rotDeg: 90 },
  ],
  reserve: [
    { x: 47, z: 12, hx: 1.4, hz: 1.0 }, // gap in the quay wall for the pier
  ],
  walkable: [
    { x: 51.5, z: 12, hx: 5, hz: 1.15 }, // pier deck
  ],
  mustReach: [
    { id: 'market', x: MARKET.x, z: MARKET.z + 2 },
    { id: 'quay', x: 52, z: 12 },
    { id: 'orchard', x: orchard(12, 0)[0], z: orchard(12, 0)[1] },
  ],
  meadow: { trees: 90, bushes: 50 },
  lampSpacing: 14,
  doorRules: [
    { kit: 'stoop_steps', chance: 0.55, x: 0, out: 0.85, rot: 'face' },
    { kit: 'flower_pot', chance: 0.7, x: [-1.8, -1.2], out: 0.4 },
    { kit: 'flower_pot', chance: 0.6, x: [1.2, 1.8], out: 0.4 },
    { kit: 'planter_box', chance: 0.35, x: [-3.2, -2.4], out: 0.45, rot: 'along' },
    { kit: 'barrel', chance: 0.22, x: [2.2, 3], out: 0.55, minWidth: 6 },
    { kit: 'crate_stack', chance: 0.16, x: [-3, -2.2], out: 0.6, minWidth: 6 },
    { kit: 'bush', chance: 0.3, x: [2.2, 3.1], out: 0.7, minWidth: 6 },
    { kit: 'bicycle', chance: 0.12, x: [-3, -2.2], out: 0.5, rot: 'along', minWidth: 7 },
  ],
  attachRules: [
    { kit: 'window_flower_box', chance: 0.7, x: [-2.4, -1.8], y: 2.1 },
    { kit: 'window_flower_box', chance: 0.7, x: [1.8, 2.4], y: 2.1 },
    { kit: 'hanging_basket', chance: 0.45, x: [1, 1.4], y: 2.6 },
    { kit: 'wall_lantern_bracket', chance: 0.5, x: [-1.2, -0.9], y: 2.3 },
    { kit: 'drainpipe', chance: 0.6, x: [-3.3, -3.1], y: 0 },
    { kit: 'vine_panel', chance: 0.7, x: [-1.5, 1.5], y: 0.4, only: 'stone' },
  ],
  waterY: -0.35,
};
