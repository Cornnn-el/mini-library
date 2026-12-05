import type { TerrainDef } from '../terrain/spec';

/** Everything the town generator needs, in meters (+Z south, -Z north). One typed file per town = single source of truth. */
export interface LaneDef { id: string; points: [number, number][]; width: number }
export interface Disc { id: string; x: number; z: number; r: number }
export interface SpecialDef {
  kit: string; x: number; z: number; rotDeg: number; tag?: string;
  /** World height of the model's origin: a number, or 'ground' (default) to sample the terrain at the footprint center. */
  y?: number | 'ground';
  /** 'terrace': use the level of the terrace that owns the footprint center instead of the sampled ground. */
  snap?: 'terrace';
  /** skip collision-free check */ force?: boolean;
}
export interface BoxDef { x: number; z: number; hx: number; hz: number; rotDeg?: number }
export type EdgeStyle = 'wall' | 'quay';
/** Island outline; each point carries the style of the edge that ends at it. */
export type IslandPoint = [number, number, EdgeStyle?];

/** Stuff placed in front of every house door / at the house base. */
export interface DoorRule {
  kit: string;
  chance: number;
  /** local x offset along the facade (m), number or [min,max] */
  x: number | [number, number];
  /** how far the prop centre sits beyond the front collider face */
  out: number;
  /** 'face' = prop front faces the lane, 'along' = prop runs along the facade */
  rot?: 'face' | 'along';
  /** only on houses at least this wide */
  minWidth?: number;
}
/** Things stuck to the facade (no colliders). */
export interface AttachRule {
  kit: string;
  chance: number;
  x: number | [number, number];
  y: number;
  /** only on these house kit names (substring match) */
  only?: string;
  mirror?: boolean;
}

export interface TownLayout {
  seed: number;
  spawn: { x: number; z: number };
  island: IslandPoint[];
  plaza: Disc;
  forecourts: Disc[];
  lanes: LaneDef[];
  /** Placed first, unconditionally. The one with tag 'library' is the library entrance. */
  specials: SpecialDef[];
  /** Placed after the houses; skipped when they would collide. */
  scatter: SpecialDef[];
  /** Areas the boundary and houses must keep free (pier gap, etc). */
  reserve: BoxDef[];
  /** Extra walkable ground outside the island outline (the pier). */
  walkable: BoxDef[];
  /** Spots the flood-fill must reach from the spawn. */
  mustReach: { id: string; x: number; z: number }[];
  /** Random trees and bushes on the open grass away from lanes and squares. */
  meadow: { trees: number; bushes: number };
  lampSpacing: number;
  doorRules: DoorRule[];
  attachRules: AttachRule[];
  /** Optional ground elevation (hills, lane profiles, terraces, stairs). Without it the town is flat at y = 0. */
  terrain?: TerrainDef;
  /** Local y of the pier deck / boats are tuned in the scene; kept here as data. */
  waterY: number;
}
