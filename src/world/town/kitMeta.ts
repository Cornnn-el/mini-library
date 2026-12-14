/* Kit contract data (footprints, heights, collider boxes) read from the GLB roots. Checked against the real GLBs in kitMeta.test.ts. */
export type KitFile = 'shared' | 'german' | 'rows' | 'asia_props' | 'asia' | 'asia_rows' | 'med_props' | 'med' | 'med_rows';
export type KitRole = 'house' | 'entrance' | 'prop' | 'pier' | 'boat' | 'landmark' | 'rock' | 'plant';
/** [cx, cy, cz, sx, sy, sz] in root-local meters */
export type ColliderTuple = readonly [number, number, number, number, number, number];
export interface KitMeta {
  file: KitFile; role: KitRole; fp: readonly [number, number]; h: number; attach: boolean;
  /**
   * Collision boxes, root-local. For stairs and landings only the narrow side-wall boxes are kept: the walkable surface
   * is the terrain ramp, so the step-band boxes (any box whose x range contains x = 0) are dropped. `walkCols` counts them.
   */
  cols: readonly ColliderTuple[]; marker?: readonly [number, number, number];
  walkCols?: number;
  /** extras.walkable = 1: the player may walk over the top (a bridge deck); its colliders only block from the sides */
  walkable?: boolean;
  /** extras.facing_exempt = 1: an open structure that needs no front toward the lane (the lookout pergola) */
  facingExempt?: boolean;
  /** stone skirt below the root origin (m); the origin sits at the door-sill level */
  skirt?: number;
  stairs?: { rise: number; run: number; width: number; steps: number; stepRise: number; stepTread: number };
}
export const KIT_GERMAN: Record<string, KitMeta> = {
  barrel: { file: 'shared', role: 'prop', fp: [0.9, 0.9], h: 0.9, attach: false, cols: [[0, 0.45, 0, 0.9, 0.9, 0.9]] },
  bench_iron: { file: 'shared', role: 'prop', fp: [1.9, 0.6], h: 1.03, attach: false, cols: [[0, 0.475, 0, 1.9, 0.95, 0.6]] },
  bicycle: { file: 'shared', role: 'prop', fp: [0.5, 1.8], h: 0.8, attach: false, cols: [[0, 0.475, 0, 0.5, 0.95, 1.8]] },
  bollard: { file: 'shared', role: 'prop', fp: [0.4, 0.4], h: 0.62, attach: false, cols: [[0, 0.31, 0, 0.3, 0.62, 0.3]] },
  bridge_flat: { file: 'shared', role: 'prop', fp: [4, 2.4], h: 0.92, attach: false, walkable: true, cols: [[0, 0.37, 1, 4, 0.74, 0.52], [0, 0.37, -1, 4, 0.74, 0.52]] },
  bush: { file: 'shared', role: 'plant', fp: [1.4, 1.4], h: 0.92, attach: false, cols: [[0, 0.45, 0, 1.3, 0.9, 1.3]] },
  cafe_chair: { file: 'shared', role: 'prop', fp: [0.5, 0.5], h: 0.9, attach: false, cols: [[0, 0.45, 0, 0.5, 0.9, 0.5]] },
  cafe_table: { file: 'shared', role: 'prop', fp: [0.9, 0.9], h: 0.75, attach: false, cols: [[0, 0.39, 0, 0.9, 0.78, 0.9]] },
  cart: { file: 'shared', role: 'prop', fp: [1.2, 2.4], h: 1.02, attach: false, cols: [[0, 0.475, -0.1, 1.3, 0.95, 1.5]] },
  crate_stack: { file: 'shared', role: 'prop', fp: [1.4, 1.2], h: 1.15, attach: false, cols: [[0, 0.575, 0, 1.4, 1.15, 1]] },
  drainpipe: { file: 'shared', role: 'prop', fp: [0.2, 0.5], h: 3.13, attach: true, cols: [] },
  fence_section: { file: 'shared', role: 'prop', fp: [2, 0.15], h: 1.1, attach: false, cols: [[0, 0.55, 0, 2, 1.1, 0.15]] },
  flower_pot: { file: 'shared', role: 'prop', fp: [0.6, 0.6], h: 0.89, attach: false, cols: [[0, 0.3, 0, 0.55, 0.6, 0.55]] },
  fountain: { file: 'shared', role: 'prop', fp: [4, 4], h: 3.03, attach: false, cols: [[0, 0.5, 0, 3.9, 1, 3.9]] },
  grass_tuft: { file: 'shared', role: 'plant', fp: [0.5, 0.5], h: 0.5, attach: false, cols: [] },
  hanging_basket: { file: 'shared', role: 'prop', fp: [0.5, 0.9], h: 0.55, attach: true, cols: [] },
  hedge_section: { file: 'shared', role: 'prop', fp: [2, 0.8], h: 1.1, attach: false, cols: [[0, 0.5, 0, 2, 1, 0.7]] },
  iron_railing_section: { file: 'shared', role: 'prop', fp: [2, 0.15], h: 1.17, attach: false, cols: [[0, 0.525, 0, 2, 1.05, 0.15]] },
  lamp_post_ornate: { file: 'shared', role: 'prop', fp: [0.6, 0.6], h: 4.26, attach: false, cols: [[0, 1.7, 0, 0.5, 3.4, 0.5]] },
  lamp_post_plain: { file: 'shared', role: 'prop', fp: [0.5, 0.5], h: 3.87, attach: false, cols: [[0, 1.6, 0, 0.4, 3.2, 0.4]] },
  market_stall: { file: 'shared', role: 'prop', fp: [3, 2], h: 2.64, attach: false, cols: [[0, 0.5, 0.65, 3, 1, 0.7], [0, 1.2, -0.85, 3, 2.4, 0.2]] },
  pier_end: { file: 'shared', role: 'pier', fp: [1.6, 2], h: 0.82, attach: false, cols: [[-0.7, 0.41, 0.85, 0.3, 0.82, 0.3], [0.7, 0.41, 0.85, 0.3, 0.82, 0.3]] },
  pier_section: { file: 'shared', role: 'pier', fp: [1.6, 2], h: 0.62, attach: false, cols: [] },
  planter_box: { file: 'shared', role: 'prop', fp: [1.3, 0.5], h: 0.79, attach: false, cols: [[0, 0.3, 0, 1.25, 0.6, 0.45]] },
  quay_wall_section: { file: 'shared', role: 'prop', fp: [2, 0.9], h: 0.9, attach: false, cols: [[0, 0.45, 0, 2, 0.9, 0.9]] },
  rock_a: { file: 'shared', role: 'rock', fp: [1.2, 1.2], h: 0.69, attach: false, cols: [[0, 0.25, 0, 1.1, 0.5, 1]] },
  rock_b: { file: 'shared', role: 'rock', fp: [1.8, 1.6], h: 0.92, attach: false, cols: [[0, 0.4, 0, 1.8, 0.8, 1.6]] },
  rock_c: { file: 'shared', role: 'rock', fp: [0.7, 0.7], h: 0.4, attach: false, cols: [[0, 0.15, 0, 0.6, 0.3, 0.55]] },
  rowboat: { file: 'shared', role: 'boat', fp: [1.1, 2.4], h: 0.54, attach: false, cols: [[0, 0.25, 0, 1.1, 0.5, 2.4]] },
  signpost: { file: 'shared', role: 'prop', fp: [0.5, 0.5], h: 2.82, attach: false, cols: [[0, 1.3, 0, 0.3, 2.6, 0.3]] },
  stone_wall_section: { file: 'shared', role: 'prop', fp: [2, 0.55], h: 1.12, attach: false, cols: [[0, 0.56, 0, 2, 1.12, 0.6]] },
  stoop_steps: { file: 'shared', role: 'prop', fp: [1.6, 1.05], h: 0.45, attach: false, cols: [[0, 0.225, 0, 1.6, 0.45, 1.05], [0, 0.15, -0.175, 1.6, 0.3, 0.7], [0, 0.075, -0.35, 1.6, 0.15, 0.35]] },
  tree_pine: { file: 'shared', role: 'prop', fp: [3, 3], h: 7.2, attach: false, cols: [[0, 1.5, 0, 0.5, 3, 0.5]] },
  tree_round: { file: 'shared', role: 'prop', fp: [5, 5], h: 8.07, attach: false, cols: [[0, 1.6, 0, 0.6, 3.2, 0.6]] },
  vine_panel: { file: 'shared', role: 'prop', fp: [2, 0.4], h: 2.73, attach: true, cols: [] },
  wall_lantern_bracket: { file: 'shared', role: 'prop', fp: [0.6, 0.6], h: 0.6, attach: true, cols: [] },
  well: { file: 'shared', role: 'prop', fp: [2, 2], h: 3.1, attach: false, cols: [[0, 0.5, 0, 1.9, 1, 1.9]] },
  window_flower_box: { file: 'shared', role: 'prop', fp: [1.1, 0.4], h: 0.6, attach: true, cols: [] },
  entrance_german: { file: 'german', role: 'entrance', fp: [11, 8], h: 9.57, attach: false, cols: [[0, 4.4, 0, 11, 8.8, 8]], marker: [0, 0, 7] },
  gate_tower: { file: 'german', role: 'landmark', fp: [3.3, 3.3], h: 9.32, attach: false, cols: [[0, 4.5, 0, 3, 9, 3]] },
  house_brick_f: { file: 'german', role: 'house', fp: [5, 6], h: 10.17, attach: false, cols: [[0, 4.625, 0, 5, 9.25, 6]] },
  house_corner_g: { file: 'german', role: 'house', fp: [8, 8], h: 8.97, attach: false, cols: [[0.3, 3.875, 1.2, 6.6, 7.75, 3.6], [-1.2, 3.875, -2.1, 3.6, 7.75, 3], [-3, 3.025, 3, 1.6, 6.05, 1.6]] },
  house_fachwerk_a: { file: 'german', role: 'house', fp: [7, 6], h: 8.97, attach: false, cols: [[0, 3.925, 0.25, 7, 7.85, 6.5]] },
  house_fachwerk_b: { file: 'german', role: 'house', fp: [6, 6], h: 9.57, attach: false, cols: [[0, 4.175, 0.175, 6, 8.35, 6.35]] },
  house_fachwerk_c: { file: 'german', role: 'house', fp: [8, 6], h: 9.47, attach: false, cols: [[0, 4.225, 0, 8, 8.45, 6]] },
  house_passage_h: { file: 'german', role: 'house', fp: [8, 6], h: 8.82, attach: false, cols: [[-2.6, 3.9, 0, 2.8, 7.8, 6], [2.6, 3.9, 0, 2.8, 7.8, 6], [0, 5.2, 0.2, 2.4, 5.2, 6.4]] },
  house_pastel_e: { file: 'german', role: 'house', fp: [7, 6], h: 8.97, attach: false, cols: [[0, 3.975, 0, 7, 7.95, 6]] },
  house_stone_d: { file: 'german', role: 'house', fp: [7, 6], h: 9.77, attach: false, cols: [[0, 4.325, 0, 7, 8.65, 6]] },
  house_arch_row: { file: 'rows', role: 'house', fp: [5, 6], h: 11.67, attach: false, cols: [[0, 5.275, 0, 5, 10.55, 6]] },
  house_brick_f_row: { file: 'rows', role: 'house', fp: [5, 6], h: 10.17, attach: false, cols: [[0, 4.625, 0, 5, 9.25, 6]] },
  house_cottage_row: { file: 'rows', role: 'house', fp: [6, 5], h: 8.02, attach: false, cols: [[0, 3.5, 0, 6, 7, 5]] },
  house_fachwerk_a_row: { file: 'rows', role: 'house', fp: [7, 6], h: 8.97, attach: false, cols: [[0, 3.925, 0, 7, 7.85, 6]] },
  house_fachwerk_b_row: { file: 'rows', role: 'house', fp: [6, 6], h: 9.57, attach: false, cols: [[0, 4.175, 0, 6, 8.35, 6]] },
  house_fachwerk_c_row: { file: 'rows', role: 'house', fp: [8, 6], h: 9.47, attach: false, cols: [[0, 4.225, 0, 8, 8.45, 6]] },
  house_pastel_e_row: { file: 'rows', role: 'house', fp: [7, 6], h: 8.97, attach: false, cols: [[0, 3.975, 0, 7, 7.95, 6]] },
  house_stone_d_row: { file: 'rows', role: 'house', fp: [7, 6], h: 9.77, attach: false, cols: [[0, 4.325, 0, 7, 8.65, 6]] },
};

/** The German table is the default one; layouts with another kit set pass their own table. */
export const KIT = KIT_GERMAN;
export type KitTable = Record<string, KitMeta>;
export const kitFile = (name: string): KitFile => KIT[name].file;

/** Local z of the front-most collider face: where the facade starts. */
export const frontZ = (name: string, table: KitTable = KIT): number => Math.max(0, ...table[name].cols.map((c) => c[2] + c[5] / 2));

/** Local z of the back-most collider face (negative). */
export const backZ = (name: string, table: KitTable = KIT): number => Math.min(0, ...table[name].cols.map((c) => c[2] - c[5] / 2));
