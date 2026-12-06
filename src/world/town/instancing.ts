import { Group, InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, StaticDrawUsage, Vector3, type Material } from 'three';
import type { Kit } from './kitLoader';
import type { Placed, Town } from './generate';
import { MaterialBank, type MatVars } from './materials';

const SKIP = /^(Collider_\d+|DoorMarker)$/;
const UP = new Vector3(0, 1, 0);

interface Part { mesh: Mesh; rel: Matrix4 }

/** Visible meshes of a kit root with their transform relative to the root. */
export function partsOf(root: Object3D): Part[] {
  root.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(root.matrixWorld).invert();
  const out: Part[] = [];
  root.traverse((o) => {
    if (SKIP.test(o.name)) return;
    if ((o as Mesh).isMesh) out.push({ mesh: o as Mesh, rel: new Matrix4().multiplyMatrices(inv, o.matrixWorld) });
  });
  return out;
}

const varsOf = (p: Placed, library: boolean): MatVars => ({ wall: p.wallVar, roof: p.roofVar, library });

export interface BuiltTown {
  group: Group;
  /** The library's Sign mesh (one-off), so the caller can paint the building name on it. */
  sign: Mesh | null;
  stats: { instancedMeshes: number; instances: number; materials: number };
}

/**
 * Turn the placement list into InstancedMeshes: one per (kit part, material variant).
 * Geometry comes straight from the kit file (shared by every instance); materials come from the bank.
 * The library stays an ordinary clone because its sign gets its own texture.
 */
export function buildTownMeshes(town: Town, kit: Kit, bank: MaterialBank): BuiltTown {
  const group = new Group();
  group.name = 'town';
  const partCache = new Map<string, Part[]>();
  const batches = new Map<string, { mesh: Mesh; mat: Material; shadow: boolean; matrices: Matrix4[] }>();
  const pos = new Vector3(), q = new Quaternion(), scl = new Vector3();
  let sign: Mesh | null = null;

  for (const p of town.placed) {
    const root = kit.roots[p.kit];
    if (!root) continue;
    if (p.tag === 'library') {
      const clone = root.clone(true);
      clone.position.set(p.x, p.y, p.z); clone.rotation.y = p.rotY; clone.scale.setScalar(p.scale);
      const dead: Object3D[] = [];
      clone.traverse((o) => {
        if (SKIP.test(o.name)) dead.push(o);
        const m = o as Mesh;
        if (m.isMesh) {
          m.material = bank.get(m.material as Material, varsOf(p, true));
          m.castShadow = true; m.receiveShadow = true;
          if (m.name === 'Sign') sign = m;
        }
      });
      dead.forEach((o) => o.removeFromParent());
      group.add(clone);
      continue;
    }
    let parts = partCache.get(p.kit);
    if (!parts) { parts = partsOf(root); partCache.set(p.kit, parts); }
    pos.set(p.x, p.y, p.z); q.setFromAxisAngle(UP, p.rotY); scl.set(p.scale * (p.stretch ?? 1), p.scale, p.scale);
    const placeM = new Matrix4().compose(pos, q, scl);
    parts.forEach((part, i) => {
      const mat = bank.get(part.mesh.material as Material, varsOf(p, false));
      const key = `${p.kit}|${i}|${mat.name}`;
      let b = batches.get(key);
      if (!b) { b = { mesh: part.mesh, mat, shadow: p.tag !== 'attach', matrices: [] }; batches.set(key, b); }
      b.matrices.push(new Matrix4().multiplyMatrices(placeM, part.rel));
    });
  }

  let instances = 0;
  for (const b of batches.values()) {
    const im = new InstancedMesh(b.mesh.geometry, b.mat, b.matrices.length);
    b.matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.setUsage(StaticDrawUsage);
    im.castShadow = b.shadow; im.receiveShadow = true;
    im.computeBoundingSphere();
    im.frustumCulled = true;
    group.add(im);
    instances += b.matrices.length;
  }
  return { group, sign, stats: { instancedMeshes: batches.size, instances, materials: bank.size } };
}
