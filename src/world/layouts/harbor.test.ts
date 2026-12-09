import { describe, expect, it } from 'vitest';
import { generateTown } from '../town/generate';
import { ASIA_LAYOUT } from './asia';
import { GERMAN_LAYOUT } from './german';

describe('asia quay shoreline', () => {
  const t = generateTown(ASIA_LAYOUT, 1);
  const walls = t.placed.filter((p) => p.kit === 'quay_wall_section');
  it('has quay wall pieces along the waterline, like the German quay', () => {
    const german = generateTown(GERMAN_LAYOUT, 1).placed.filter((p) => p.kit === 'quay_wall_section').length;
    expect(walls.length).toBeGreaterThanOrEqual(german - 2);
  });
  it('leaves the gap for the pier (no wall within 1 m of the pier axis)', () => {
    expect(walls.some((w) => Math.abs(w.z - 12) < 1 && w.x > 46)).toBe(false);
  });
  it('sets every wall on the quay level', () => { for (const w of walls) expect(w.y).toBeCloseTo(0, 1); });
});

import { auditTerrain } from '../terrain/audit';
describe('pier ground rule', () => {
  it('holds for both towns', () => {
    for (const l of [GERMAN_LAYOUT, ASIA_LAYOUT]) expect(auditTerrain(generateTown(l, 1)).errors.filter((e) => e.startsWith('pier ground'))).toEqual([]);
  });
  it('fails when the hill reaches the pier (no flat pier terrace)', () => {
    const bad = { ...ASIA_LAYOUT, terrain: { ...ASIA_LAYOUT.terrain, terraces: (ASIA_LAYOUT.terrain?.terraces ?? []).filter((x) => x.id !== 'pier' && x.id !== 't0'), hills: [{ x: 52, z: 12, h: 2, rx: 8, rz: 8 }] } as NonNullable<typeof ASIA_LAYOUT.terrain> };
    expect(auditTerrain(generateTown(bad, 1)).errors.some((e) => e.startsWith('pier ground'))).toBe(true);
  });
});

import { obbsOverlap } from '../town/obb';

describe.each([['german', GERMAN_LAYOUT], ['asia', ASIA_LAYOUT]] as const)('quay wall at the pier (%s)', (_name, layout) => {
  const t = generateTown(layout, 1);
  const deck = t.walkable[0], deckW = deck.hz * 2;
  const wallCols = t.colliders.filter((c) => c.placed.kit === 'quay_wall_section');
  // the long quay edge runs along x = 47; the pier crosses it at z = 12
  const line = wallCols.filter((c) => Math.abs(c.obb.cx - 47) < 0.3).map((c) => c.obb).sort((a, b) => a.cz - b.cz);
  const below = line.filter((o) => o.cz < deck.z), above = line.filter((o) => o.cz > deck.z);
  const lowEnd = Math.max(...below.map((o) => o.maxZ)), highStart = Math.min(...above.map((o) => o.minZ));

  it('leaves a gap as wide as the deck, at most 0.4 m wider', () => {
    expect(highStart - lowEnd).toBeGreaterThanOrEqual(deckW);
    expect(highStart - lowEnd).toBeLessThanOrEqual(deckW + 0.4);
  });
  it('meets the deck edge within 0.15 m on both sides', () => {
    expect(deck.z - deck.hz - lowEnd).toBeGreaterThanOrEqual(0);
    expect(deck.z - deck.hz - lowEnd).toBeLessThanOrEqual(0.15);
    expect(highStart - (deck.z + deck.hz)).toBeGreaterThanOrEqual(0);
    expect(highStart - (deck.z + deck.hz)).toBeLessThanOrEqual(0.15);
  });
  it('has no wall box overlapping a walkable box', () => {
    for (const c of wallCols) for (const w of t.walkable) expect(obbsOverlap(c.obb, w.obb), `wall at (${c.obb.cx}, ${c.obb.cz})`).toBe(false);
  });
  it('scales colliders with the shortened pieces', () => {
    const scaled = t.placed.filter((p) => p.kit === 'quay_wall_section' && p.stretch !== undefined);
    expect(scaled.length).toBeGreaterThanOrEqual(2);
    for (const p of scaled) {
      const c = wallCols.find((x) => x.placed === p)!;
      expect(c.obb.hx * 2).toBeCloseTo(2 * p.stretch!, 6);
      expect(p.stretch!).toBeGreaterThan(0);
      expect(p.stretch!).toBeLessThan(1);
    }
  });
  it('keeps a bollard at each wall end', () => {
    const bolls = t.placed.filter((p) => p.kit === 'bollard');
    for (const end of [lowEnd, highStart]) expect(bolls.some((b) => Math.abs(b.z - end) <= 0.6 && Math.abs(b.x - 46.1) < 0.2)).toBe(true);
  });
});
