import { BufferGeometry, InstancedMesh, Material, Texture, type Object3D } from 'three';

export interface DisposeReport { geometries: number; materials: number; textures: number; instanced: number }

/**
 * Free the GPU side of everything under `root`: geometries, materials, the textures those materials hold, and
 * instance buffers. Every object is disposed once even when meshes share it. Then the children are detached.
 * `keepGeometries` is for assets owned elsewhere (for example the cached kit file).
 */
export function disposeObject3D(root: Object3D, opts: { keepGeometries?: ReadonlySet<BufferGeometry> } = {}): DisposeReport {
  const geos = new Set<BufferGeometry>(), mats = new Set<Material>(), texs = new Set<Texture>(), inst = new Set<InstancedMesh>();
  root.traverse((o) => {
    const m = o as { geometry?: BufferGeometry; material?: Material | Material[] };
    if (m.geometry instanceof BufferGeometry && !opts.keepGeometries?.has(m.geometry)) geos.add(m.geometry);
    if (m.material) for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mat);
    if ((o as InstancedMesh).isInstancedMesh) inst.add(o as InstancedMesh);
  });
  for (const mat of mats) for (const v of Object.values(mat)) if (v instanceof Texture) texs.add(v);
  inst.forEach((i) => i.dispose());
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  texs.forEach((t) => t.dispose());
  root.clear();
  return { geometries: geos.size, materials: mats.size, textures: texs.size, instanced: inst.size };
}
