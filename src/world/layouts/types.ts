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
  /** scatter only: may stand outside the island outline, in the shallows (a sea stack) */ force?: boolean;
  /** seeded scale range [min, max] drawn once per piece (cliff chunks, sea stacks); colliders scale with it */
  scale?: [number, number];
  /** scatter only: a plant on a slope, set this many meters into the ground and exempt from the flatness test */
  sink?: number;
  /** scatter only: 'shrink' retries a skipped wall piece shortened (stretch 0.9 .. 0.4) and slid sideways along its length */
  fit?: 'shrink';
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
export type SlotKind = 'balcony' | 'awning' | 'lantern' | 'sign' | 'plaque';
/** Per house model and slot kind: [x from the facade centre, y of the kit origin, width of the opening or wall spot]. */
export type FacadeSlots = Record<string, Partial<Record<SlotKind, readonly (readonly [number, number, number])[]>>>;
export interface AttachRule {
  kit: string;
  chance: number;
  /** with `slot` (and a layout `facadeSlots` table) the kit is hung at one of the house model's slots of that kind and x/y are ignored */
  slot?: SlotKind;
  x: number | [number, number];
  y: number;
  /** only on these house kit names (substring match) */
  only?: string;
  mirror?: boolean;
}

export interface HousePools {
  /** free-standing houses: row ends, corners, singles */
  detached: string[];
  /** bases whose `<base>_row` twin exists; chained edge to edge */
  rowBases: string[];
  /** low walls, fences and hedges that close gaps and mark the island edge */
  fillers: string[];
  /** depth (m) of the stone skirt under a house door sill; houses are placed only where the ground under the footprint stays within it */
  skirt?: number;
  /** terrace retaining walls: the low piece, the tall piece (used where the drop exceeds 1.55 m) and the lamp post kit; the Asia names when absent */
  walls?: { low: string; tall: string };
  lamp?: string;
  /** how many wall colors the seeded picks range over (default 5) */
  wallVariants?: number;
  /** rocks along the island shore (default rock_a/b/c at town scale) with an optional seeded scale range */
  shoreRocks?: { kits: string[]; scale?: [number, number] };
  /**
   * 'min-ends': every filler, island-edge and terrace wall piece stands at the lowest of the ground under its two ends and middle (real length
   * and heading), and a piece whose ends differ by more than 0.25 m is split into shorter ones or moved to the flat side, so none hangs over a drop.
   */
  groundMode?: 'min-ends';
}
export interface TownLayout {
  seed: number;
  /** which kit files and contract table this layout is built from (default 'german') */
  kitSet?: 'german' | 'asia' | 'med';
  /** house, wall and tree pools; the German kit's when absent */
  houses?: HousePools;
  /** the decor overlap pass: attachables and props keep out of each other, out of stair openings and out of the 2.4 m clear strip */
  decorOverlap?: boolean;
  /** opt-in validator rule: no terrace rim with a drop above 0.6 m may be walkable (see rimWalk.ts) */
  edgeRule?: boolean;
  /** mounting slots per house model; attach rules with a `slot` pick from them instead of a random x and a fixed y */
  facadeSlots?: FacadeSlots;
  /** tall trees camera must not sit in (third-person camera height is clamped, see MAX_CAMERA_RISE) */
  canopy?: boolean;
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
  meadow: { trees: number; bushes: number; treeKits?: string[]; bushKits?: string[] };
  /** trees standing outside the island walls (default: the German pine / round tree) */
  edgeTrees?: string[];
  lampSpacing: number;
  doorRules: DoorRule[];
  attachRules: AttachRule[];
  /** Optional ground elevation (hills, lane profiles, terraces, stairs). Without it the town is flat at y = 0. */
  terrain?: TerrainDef;
  /** Local y of the pier deck / boats are tuned in the scene; kept here as data. */
  waterY: number;
  /** Rule-driven dressing along lanes (Asia town). */
  lineRules?: LineRules;
}
export interface LineRules {
  /** utility poles every `spacing` m along a lane, with a wire span between neighbours */
  poles?: { lane: string; spacing: number; side: 1 | -1; from?: number; to?: number }[];
  /** lantern strings across the lane between facing houses */
  strings?: { lane: string; every: number; from?: number; to?: number; kit?: string; len?: number; y?: number }[];
  /** tall plane trees whose canopy covers the lane */
  trees?: { lane: string; every: number; kit: string; from?: number; to?: number }[];
  /** chance that a retaining wall carries an ivy panel */
  ivyChance?: number;
  /** kit stuck on those retaining walls (default ivy_panel) */
  wallPanel?: string;
  /**
   * 'flush': the wall panel is mounted only on the vertical face of a retaining wall (0.02 m off the face, base on the local ground, heading along the
   * wall normal, never in front of a slope or cliff). Walls whose face looks at a slope get a clump of `slopeBushes` instead, at half the panel chance.
   */
  panelMode?: 'flush';
  slopeBushes?: { kits: string[]; clump: [number, number] };
}
