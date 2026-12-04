import { describe, expect, it } from 'vitest';
import { compassEntries, relativeBearing, markerPosition } from './compass';

const docks = [{ id: 'a', name: 'Alpha', x: 0, z: -100 }, { id: 'b', name: 'Beta', x: 100, z: 0 }, { id: 'c', name: 'Gamma', x: 0, z: 100 }];

describe('compass', () => {
  it('bearing is relative to where the bow points: ahead = 0, right = positive', () => {
    expect(relativeBearing({ x: 0, z: 0 }, Math.PI, { x: 0, z: -100 })).toBeCloseTo(0); // facing north, dock to the north
    expect(relativeBearing({ x: 0, z: 0 }, Math.PI, { x: 100, z: 0 })).toBeCloseTo(Math.PI / 2); // dock to the east = right
    expect(Math.abs(relativeBearing({ x: 0, z: 0 }, Math.PI, { x: 0, z: 100 }))).toBeCloseTo(Math.PI);
  });
  it('lists every dock with its name and distance in whole meters, nearest first', () => {
    const e = compassEntries({ x: 0, z: -40 }, Math.PI, docks);
    expect(e.map((x) => x.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(e[0].distance).toBe(60);
    expect(e.every((x) => Number.isInteger(x.distance))).toBe(true);
  });
  it('places markers on a strip of +-100 degrees and pins the ones outside to the edge', () => {
    expect(markerPosition(0)).toEqual({ frac: 0.5, edge: null });
    expect(markerPosition(Math.PI / 2).frac).toBeGreaterThan(0.5);
    expect(markerPosition(Math.PI)).toEqual({ frac: 1, edge: 'right' });
    expect(markerPosition(-Math.PI)).toEqual({ frac: 0, edge: 'left' });
  });
});
