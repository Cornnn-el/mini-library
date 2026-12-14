import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Texture, type BufferGeometry, type Material, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { disposeObject3D } from '../../sea/dispose';
import { generateTown } from './generate';
import { buildTownMeshes } from './instancing';
import type { Kit } from './kitLoader';
import { kitLease } from './kitRelease';
import { KIT_SETS, type KitSetId } from './kitSets';
import { MaterialBank } from './materials';
import { ASIA_LAYOUT } from '../layouts/asia';
import { GERMAN_LAYOUT } from '../layouts/german';

/**
 * Stands in for renderer.info.memory: an object counts as uploaded the first time it is drawn and as freed when it fires
 * its dispose event. Drawing an already freed object uploads it again, exactly like WebGLRenderer does.
 */
class Ledger {
  geometries = 0; textures = 0;
  private seen = new Set<unknown>();
  private tracked(o: BufferGeometry | Texture, kind: 'geometries' | 'textures') {
    if (this.seen.has(o)) return;
    this.seen.add(o); this[kind]++;
    const free = () => { o.removeEventListener('dispose', free); this.seen.delete(o); this[kind]--; }; // like the renderer: only the first dispose counts
    o.addEventListener('dispose', free);
  }
  draw(root: Object3D) {
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      this.tracked(m.geometry, 'geometries');
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) for (const v of Object.values(mat)) if (v instanceof Texture) this.tracked(v, 'textures');
    });
  }
}

/** A kit with one textured box per root name, standing in for the GLBs. */
function fakeKit(id: KitSetId): Kit {
  const roots: Record<string, Object3D> = {};
  for (const name of Object.keys(KIT_SETS[id].table)) {
    const g = new Group(); g.name = name;
    const mat = new MeshStandardMaterial({ map: new Texture() }); mat.name = 'wall';
    g.add(new Mesh(new BoxGeometry(), mat));
    roots[name] = g;
  }
  const kit: Kit = {
    id, roots, table: KIT_SETS[id].table,
    dispose() {
      const geos = new Set<BufferGeometry>(), mats = new Set<Material>();
      for (const r of Object.values(roots)) r.traverse((o) => { const m = o as Mesh; if (m.isMesh) { geos.add(m.geometry); mats.add(m.material as Material); } });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => { (m as MeshStandardMaterial).map?.dispose(); m.dispose(); });
      for (const k of Object.keys(roots)) delete roots[k];
    },
  };
  return kit;
}

describe.each([['german', GERMAN_LAYOUT], ['asia', ASIA_LAYOUT]] as const)('GPU memory accounting (%s)', (id, layout) => {
  const town = generateTown(layout, 1);
  /** One island visit, in the order World.tsx and TownScene.tsx free things: scene first, then the kit a tick later. */
  const visit = (ledger: Ledger, drawAfterKitFree = false) => {
    const kit = fakeKit(id), bank = new MaterialBank();
    const lease = kitLease(kit, (fn) => fn());
    lease.acquire();
    const built = buildTownMeshes(town, kit, bank);
    ledger.draw(built.group);
    disposeObject3D(built.group); bank.dispose(); // TownScene unmount
    lease.release(); // KitScope unmount
    if (drawAfterKitFree) ledger.draw(new Group().add(...Object.values(kit.roots)));
  };
  it('returns geometries and textures to the baseline after 10 island visits', () => {
    const ledger = new Ledger();
    visit(ledger);
    const base = { g: ledger.geometries, t: ledger.textures };
    for (let i = 0; i < 10; i++) visit(ledger);
    expect({ g: ledger.geometries, t: ledger.textures }).toEqual(base);
    expect(base).toEqual({ g: 0, t: 0 });
  });
  it('would grow if a kit were drawn again after it was freed (the leak this guards against)', () => {
    const ledger = new Ledger();
    // kit.dispose() empties roots, so draw a surviving root by hand: the real bug drew the boat that still sat in the scene
    const kit = fakeKit(id); const survivor = Object.values(kit.roots)[0];
    ledger.draw(survivor); kit.dispose(); expect(ledger.geometries).toBe(0);
    ledger.draw(survivor); expect(ledger.geometries).toBe(1);
  });
});
