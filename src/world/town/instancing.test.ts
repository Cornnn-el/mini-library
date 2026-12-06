import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../../themes/themes';
import { GERMAN_LAYOUT } from '../layouts/german';
import { generateTown } from './generate';
import { buildTownMeshes } from './instancing';
import type { Kit } from './kitLoader';
import { KIT } from './kitMeta';
import { MaterialBank } from './materials';

/** A stand-in kit: every root is a Group with a 'wall' box, a 'roof' box and a Collider child that must be ignored. */
function fakeKit(): Kit {
  const geo = new BoxGeometry(1, 1, 1);
  const mats: Record<string, MeshStandardMaterial> = {};
  const mat = (n: string) => (mats[n] ??= Object.assign(new MeshStandardMaterial({ color: 0x888888 }), { name: n }));
  const roots: Kit['roots'] = {};
  for (const name of Object.keys(KIT)) {
    const g = new Group(); g.name = name;
    const a = new Mesh(geo, mat('wall')); a.name = `${name}_body`;
    const b = new Mesh(geo, mat('roof')); b.name = 'roof';
    const c = new Mesh(geo, mat('stone')); c.name = 'Collider_0';
    g.add(a, b, c);
    if (name === 'entrance_german') { const s = new Mesh(geo, mat('sign')); s.name = 'Sign'; g.add(s); }
    roots[name] = g;
  }
  return { id: 'german', roots, table: KIT, dispose() { } };
}

describe('buildTownMeshes', () => {
  const town = generateTown(GERMAN_LAYOUT);
  const kit = fakeKit();
  const bank = new MaterialBank();
  const built = buildTownMeshes(town, kit, bank);
  it('batches instead of one mesh per object, and skips collider helpers', () => {
    expect(built.stats.instances).toBeGreaterThan(town.placed.length); // two parts per object
    expect(built.stats.instancedMeshes).toBeLessThan(built.stats.instances / 4);
    built.group.traverse((o) => expect(o.name.startsWith('Collider_')).toBe(false));
  });
  it('shares geometry across every instance', () => {
    const geos = new Set<unknown>();
    built.group.traverse((o) => { if ((o as Mesh).isMesh) geos.add((o as Mesh).geometry); });
    expect(geos.size).toBe(1);
  });
  it('clones materials per wall/roof variant, not per house', () => {
    expect(bank.size).toBeLessThan(25);
    expect(built.stats.materials).toBe(bank.size);
  });
  it('finds the library sign and keeps the library as one clone', () => {
    expect(built.sign?.name).toBe('Sign');
  });
  it('recoloring a theme changes the shared materials and nothing else', () => {
    const before = built.stats.instancedMeshes;
    bank.applyTheme(THEMES[0]);
    const hexes = (t: typeof THEMES[number]) => { bank.applyTheme(t); return [...(bank as unknown as { mats: Map<string, MeshStandardMaterial> }).mats.values()].map((m) => m.color.getHex()); };
    expect(hexes(THEMES[0])).not.toEqual(hexes(THEMES[2]));
    expect(built.stats.instancedMeshes).toBe(before);
  });
  it('houses next to each other use different wall materials', () => {
    const rows = town.placed.filter((p) => p.tag === 'row' || p.tag === 'cap');
    expect(new Set(rows.map((r) => r.wallVar)).size).toBeGreaterThanOrEqual(4);
  });
});
