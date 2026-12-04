import { BOARD_INSET, BOARD_RADIUS, DOCK_ZONE_OFFSET, ISLAND_RING_RADIUS, KIT_SCALE, SHORE_MARGIN } from '../config';
import { GERMAN_LAYOUT } from '../world/layouts/german';
import type { TownLayout } from '../world/layouts/types';
import { KIT } from '../world/town/kitMeta';
import type { Circle } from './boat';

/** Everything the sea needs to know about one town, measured from its layout (town-local meters). */
export interface IslandMeasure {
  /** Center of the island's bounding box: the point the island is rotated around. */
  pivot: { x: number; z: number };
  /** Radius of the circular shore collider. */
  shoreRadius: number;
  pierTip: { x: number; z: number };
  boarding: { x: number; z: number };
  dockZone: { x: number; z: number };
  /** Half width of the island outline along x and z. */
  half: { x: number; z: number };
}

export function measureIsland(layout: TownLayout, scale = KIT_SCALE): IslandMeasure {
  const xs = layout.island.map((p) => p[0] * scale), zs = layout.island.map((p) => p[1] * scale);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const pivot = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
  const half = { x: (maxX - minX) / 2, z: (maxZ - minZ) / 2 };
  // The pier runs east along +x: its tip is the far end of the last deck piece.
  const deck = layout.specials.filter((s) => s.tag === 'pier');
  if (!deck.length) throw new Error('layout has no pier');
  const tipX = Math.max(...deck.map((s) => (s.x + KIT[s.kit].fp[1] / 2) * scale));
  const pierZ = deck.reduce((a, s) => a + s.z, 0) / deck.length * scale;
  const pierTip = { x: tipX, z: pierZ };
  const tipDist = Math.hypot(tipX - pivot.x, pierZ - pivot.z);
  // The shore circle hugs the island, but always leaves the pier tip (and so the dock zone beyond it) outside.
  const shoreRadius = Math.min(Math.min(half.x, half.z) + SHORE_MARGIN, tipDist - 3);
  return {
    pivot, half, shoreRadius, pierTip,
    boarding: { x: tipX - BOARD_INSET, z: pierZ },
    dockZone: { x: tipX + DOCK_ZONE_OFFSET, z: pierZ },
  };
}

/** All islands use the German town layout for now. */
export const ISLAND: IslandMeasure = measureIsland(GERMAN_LAYOUT);
export const SHORE_RADIUS = ISLAND.shoreRadius;
export const boardingLocal = () => ({ ...ISLAND.boarding, r: BOARD_RADIUS });

/** Slot k sits at k * 45 degrees on the ring; 0 = east (+x), 90 = south (+z), like the town's own axes. */
export const slotAngle = (k: number) => (k * Math.PI) / 4;
export const slotCenter = (k: number) => ({ x: ISLAND_RING_RADIUS * Math.cos(slotAngle(k)), z: ISLAND_RING_RADIUS * Math.sin(slotAngle(k)) });
/** Rotation around Y that turns the island's local +x (its dock side) towards the ring center. */
export const islandYaw = (k: number) => Math.PI - slotAngle(k);
/** World direction of the island's local +x. */
export const islandAxis = (k: number) => { const t = islandYaw(k); return { x: Math.cos(t), z: -Math.sin(t) }; };

/** A town-local point seen from the sea: rotate around the island center, then move to the slot. */
export function islandToWorld(k: number, lx: number, lz: number) {
  const t = islandYaw(k), c = slotCenter(k);
  const dx = lx - ISLAND.pivot.x, dz = lz - ISLAND.pivot.z;
  return { x: c.x + dx * Math.cos(t) + dz * Math.sin(t), z: c.z - dx * Math.sin(t) + dz * Math.cos(t) };
}

export const dockZoneWorld = (k: number) => islandToWorld(k, ISLAND.dockZone.x, ISLAND.dockZone.z);

/** The circle around the island plus a few small ones along the pier, so the boat cannot drive through the planks. */
export function shoreCircles(k: number): Circle[] {
  const c = slotCenter(k);
  const out: Circle[] = [{ x: c.x, z: c.z, r: ISLAND.shoreRadius }];
  for (const back of [0.6, 2.6]) {
    const p = islandToWorld(k, ISLAND.pierTip.x - back, ISLAND.pierTip.z);
    out.push({ x: p.x, z: p.z, r: 1.3 });
  }
  return out;
}

/** Where the boat appears after setting sail: just beyond the dock zone, bow pointing away from the island. */
export function departurePose(k: number, zoneRadius: number, gap: number) {
  const d = dockZoneWorld(k), a = islandAxis(k), off = zoneRadius + gap;
  return { x: d.x + a.x * off, z: d.z + a.z * off, heading: Math.atan2(a.x, a.z) };
}
