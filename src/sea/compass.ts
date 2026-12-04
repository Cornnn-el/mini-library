export interface DockPoint { id: string; name: string; x: number; z: number }
export interface CompassEntry { id: string; name: string; /** radians; 0 = dead ahead, positive = to the right */ bearing: number; distance: number }

/** Strip shows this far to each side of the bow (radians, 100 degrees). */
export const COMPASS_HALF = (100 * Math.PI) / 180;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Angle from the bow to a point. Positive = to the right (the boat turns right by lowering its heading). */
export function relativeBearing(from: { x: number; z: number }, heading: number, to: { x: number; z: number }): number {
  return wrap(heading - Math.atan2(to.x - from.x, to.z - from.z));
}

export function compassEntries(from: { x: number; z: number }, heading: number, docks: readonly DockPoint[]): CompassEntry[] {
  return docks
    .map((d) => ({ id: d.id, name: d.name, bearing: relativeBearing(from, heading, d), distance: Math.round(Math.hypot(d.x - from.x, d.z - from.z)) }))
    .sort((a, b) => a.distance - b.distance);
}

/** 0..1 across the strip; markers beyond the strip are pinned to the nearer edge. */
export function markerPosition(bearing: number): { frac: number; edge: 'left' | 'right' | null } {
  if (bearing > COMPASS_HALF) return { frac: 1, edge: 'right' };
  if (bearing < -COMPASS_HALF) return { frac: 0, edge: 'left' };
  return { frac: 0.5 + bearing / (2 * COMPASS_HALF), edge: null };
}
