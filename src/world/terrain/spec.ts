/**
 * Terrain description a layout can carry (optional `terrain` section) and the queries the game asks of it.
 * Coordinates are world meters (the town scale is 1); positions use the same polar convention as the layouts:
 * a direction angle of 0 degrees points east (+x), 90 degrees points south (+z).
 */
export interface Rect { x: number; z: number; hx: number; hz: number; rotDeg?: number }
export type Shape = { rect: Rect } | { disc: { x: number; z: number; r: number } } | { poly: [number, number][] };

/** Seeded-free gaussian bump; rz > rx makes a ridge. Height h at the center, rotDeg turns the x axis. */
export interface HillDef { x: number; z: number; h: number; rx: number; rz?: number; rotDeg?: number }
/** Hills drawn from a seed (deterministic): count bumps or ridges inside an area. */
export interface HillSeedDef {
  seed: number; count: number;
  area: { x0: number; z0: number; x1: number; z1: number };
  height: [number, number]; radius: [number, number]; ridgeChance?: number;
}
/** Control point of a lane profile: arc length from the lane start (m) and the ground height there. */
export interface ProfilePoint { s: number; y: number }
export interface LaneProfileDef { lane: string; points: ProfilePoint[]; /** meters over which the lane blends into the terrain beside it (default 2.5) */ shoulder?: number }
export interface TerraceDef {
  id: string; y: number; shape: Shape;
  /** 'cliff' = near-vertical drop (default), 'slope' = smooth blend over `slope` meters (default 3) */
  edge?: 'cliff' | 'slope'; slope?: number;
  /** Retaining walls (kit pieces) are set along the edges of a rectangular cliff terrace wherever the ground beside it differs. */
  walls?: boolean;
}
/** Stairs between two levels. (x, z) is the middle of the bottom edge; dirDeg points uphill. The ramp is what the player walks, the steps are only visual. */
export interface StairsDef {
  id: string; x: number; z: number; dirDeg: number; width: number; steps: number;
  y0: number; y1: number; rise?: number; tread?: number;
  /** Kit flight placed on the ramp (origin at the bottom, climbing toward local -Z), e.g. 'stone_stairs_m'. */
  kit?: string;
}
export interface TerrainDef {
  baseY?: number;
  hills?: HillDef[];
  hillSeed?: HillSeedDef;
  laneProfiles?: LaneProfileDef[];
  terraces?: TerraceDef[];
  stairs?: StairsDef[];
}

export type FeatureKind = 'stairs' | 'terrace' | 'lane' | 'hill' | 'base';
export interface Sample { y: number; kind: FeatureKind; id: string }

export interface TerrainBounds { x0: number; z0: number; x1: number; z1: number }

/** A compiled terrain. `flat` terrains (no section in the layout) are exactly y = 0 everywhere. */
export interface Terrain {
  flat: boolean;
  bounds: TerrainBounds;
  groundHeight(x: number, z: number): number;
  /** Which feature owns the point, by priority stairs > terrace > lane > hill > base. */
  kind(x: number, z: number): FeatureKind;
  sample(x: number, z: number, out?: Sample): Sample;
  /** Ground gradient (dy/dx, dy/dz). Exact on stairs, central difference elsewhere. */
  gradient(x: number, z: number, out?: { x: number; z: number }): { x: number; z: number };
  /** Rise over run, always >= 0. */
  slope(x: number, z: number): number;
  normal(x: number, z: number, out?: { x: number; y: number; z: number }): { x: number; y: number; z: number };
  /** True when the point lies on a walkable stairs ramp. */
  onStairs(x: number, z: number): boolean;
  /** Highest ground in the terrain (a safe ceiling for ray tests). */
  maxY: number;
  /** Boxes (stairs, lanes with profiles, terraces plus their edge band) where the mesh wants fine cells. */
  hot: readonly TerrainBounds[];
  stairs: readonly CompiledStairs[];
  terraces: readonly CompiledTerrace[];
  def: TerrainDef | null;
}
export interface CompiledStairs { def: StairsDef; rise: number; tread: number; length: number; dx: number; dz: number }
export interface CompiledTerrace { def: TerraceDef }
