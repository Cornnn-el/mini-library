import type { BufferGeometry, Material, Mesh, Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KIT_SETS, type KitSetId } from './kitSets';
import type { KitTable } from './kitMeta';

export interface Kit {
  id: KitSetId;
  roots: Record<string, Object3D>;
  /** contract table of this set (footprints, colliders, ...) */
  table: KitTable;
  /** Frees the kit's geometries, materials and textures. Call when the island is left. */
  dispose(): void;
}

const base = `${import.meta.env.BASE_URL}models/kit/`;
export const kitUrls = (id: KitSetId) => KIT_SETS[id].files.map((f) => base + f);

/**
 * Loads exactly the files of one kit set and indexes their root nodes by name. Every call loads afresh
 * (the browser cache serves the bytes), so each caller owns its kit and `dispose()` can never free another caller's.
 */
export async function loadKit(id: KitSetId): Promise<Kit> {
  const gltfs = await Promise.all(kitUrls(id).map((u) => new GLTFLoader().loadAsync(u)));
  const roots: Record<string, Object3D> = {};
  for (const g of gltfs) for (const n of [...g.scene.children]) roots[n.name] = n;
  const disposed = { v: false };
  return {
    id, roots, table: KIT_SETS[id].table,
    dispose() {
      if (disposed.v) return;
      disposed.v = true;
      const geos = new Set<BufferGeometry>(), mats = new Set<Material>();
      for (const r of Object.values(roots)) r.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh) return;
        geos.add(m.geometry);
        for (const mt of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mt);
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((mt) => { for (const v of Object.values(mt)) (v as { isTexture?: boolean; dispose?: () => void } | null)?.isTexture && (v as { dispose: () => void }).dispose(); mt.dispose(); });
      for (const k of Object.keys(roots)) delete roots[k];
    },
  };
}
