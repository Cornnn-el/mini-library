import { describe, expect, it } from 'vitest';
import { BOARD_RADIUS, DOCK_ZONE_RADIUS, ISLAND_RING_RADIUS, MAX_ISLANDS } from '../config';
import { GERMAN_LAYOUT } from '../world/layouts/german';
import { boardingLocal, dockZoneWorld, islandAxis, islandToWorld, islandYaw, measureIsland, ISLAND, shoreCircles, slotAngle, slotCenter } from './layout';

describe('ring layout', () => {
  it('slot k sits at k*45 degrees on the ring', () => {
    expect(slotAngle(1)).toBeCloseTo(Math.PI / 4);
    const c0 = slotCenter(0), c2 = slotCenter(2), c4 = slotCenter(4);
    expect(c0.x).toBeCloseTo(ISLAND_RING_RADIUS); expect(c0.z).toBeCloseTo(0);
    expect(c2.x).toBeCloseTo(0); expect(c2.z).toBeCloseTo(ISLAND_RING_RADIUS);
    expect(c4.x).toBeCloseTo(-ISLAND_RING_RADIUS);
    for (let k = 0; k < MAX_ISLANDS; k++) expect(Math.hypot(slotCenter(k).x, slotCenter(k).z)).toBeCloseTo(ISLAND_RING_RADIUS);
  });
  it('every island is rotated so its dock axis (local +x) points at the ring center', () => {
    for (let k = 0; k < MAX_ISLANDS; k++) {
      const a = islandAxis(k), c = slotCenter(k);
      expect(a.x * c.x + a.z * c.z).toBeCloseTo(-ISLAND_RING_RADIUS); // anti-parallel to the radius vector
      expect(Math.hypot(a.x, a.z)).toBeCloseTo(1);
    }
  });
  it('maps island-local points to the world with that rotation around the island center', () => {
    const p = islandToWorld(0, ISLAND.pivot.x, ISLAND.pivot.z);
    expect(p.x).toBeCloseTo(ISLAND_RING_RADIUS); expect(p.z).toBeCloseTo(0);
    const q = islandToWorld(0, ISLAND.pivot.x + 10, ISLAND.pivot.z); // 10 m along the dock axis
    expect(q.x).toBeCloseTo(ISLAND_RING_RADIUS - 10);
    expect(islandYaw(2)).toBeCloseTo(Math.PI / 2);
  });
  it('the dock zones of neighbouring islands stay well apart and clear of every shore', () => {
    const zones = Array.from({ length: MAX_ISLANDS }, (_, k) => dockZoneWorld(k));
    for (let i = 0; i < zones.length; i++) {
      for (let j = i + 1; j < zones.length; j++) expect(Math.hypot(zones[i].x - zones[j].x, zones[i].z - zones[j].z)).toBeGreaterThan(60);
      for (let k = 0; k < MAX_ISLANDS; k++) for (const s of shoreCircles(k)) expect(Math.hypot(zones[i].x - s.x, zones[i].z - s.z)).toBeGreaterThan(s.r + DOCK_ZONE_RADIUS);
    }
  });
});

describe('measured from the German town', () => {
  const m = measureIsland(GERMAN_LAYOUT, 1);
  it('finds the east pier tip, the boarding circle and the dock zone along the pier axis', () => {
    expect(m.pierTip.x).toBeCloseTo(55); expect(m.pierTip.z).toBeCloseTo(12);
    expect(m.boarding.x).toBeLessThan(m.pierTip.x); expect(m.boarding.z).toBeCloseTo(12);
    expect(m.dockZone.x).toBeGreaterThan(m.pierTip.x + DOCK_ZONE_RADIUS); expect(m.dockZone.z).toBeCloseTo(12);
  });
  it('shore radius keeps the pier tip and the whole dock zone outside the circle', () => {
    const tip = Math.hypot(m.pierTip.x - m.pivot.x, m.pierTip.z - m.pivot.z);
    const dz = Math.hypot(m.dockZone.x - m.pivot.x, m.dockZone.z - m.pivot.z);
    expect(m.shoreRadius).toBeLessThan(tip);
    expect(m.shoreRadius).toBeLessThan(dz - DOCK_ZONE_RADIUS);
    expect(m.shoreRadius).toBeGreaterThan(40); // an island about 100 m wide
  });
  it('the boarding circle is on the pier deck, inside the player\'s reach', () => {
    expect(boardingLocal().r).toBe(BOARD_RADIUS);
  });
});

describe('departure', () => {
  it('puts the boat just outside the dock zone, facing away from the island, clear of every shore', async () => {
    const { departurePose } = await import('./layout');
    for (let k = 0; k < MAX_ISLANDS; k++) {
      const p = departurePose(k, DOCK_ZONE_RADIUS, 4), d = dockZoneWorld(k), a = islandAxis(k);
      expect(Math.hypot(p.x - d.x, p.z - d.z)).toBeCloseTo(DOCK_ZONE_RADIUS + 4);
      expect(Math.sin(p.heading)).toBeCloseTo(a.x); expect(Math.cos(p.heading)).toBeCloseTo(a.z);
      for (const s of shoreCircles(k)) expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeGreaterThan(s.r + 1.8);
    }
  });
});
