import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    async loadAsync(url: string) {
      const g = new Group();
      const m = new Mesh(new BoxGeometry(), new MeshStandardMaterial());
      m.name = url.split('/').pop()!;
      g.add(m);
      return { scene: g };
    }
  },
}));

import { kitUrls, loadKit } from './kitLoader';

describe('kit loader', () => {
  it('loads only the files of the requested set', () => {
    expect(kitUrls('asia').map((u) => u.split('/').pop())).toEqual(['kit_shared.glb', 'kit_asia_props.glb', 'kit_asia.glb', 'kit_asia_rows.glb']);
    expect(kitUrls('german').some((u) => u.includes('asia'))).toBe(false);
  });
  it('dispose frees geometries and materials, empties the roots and is safe twice', async () => {
    const kit = await loadKit('asia');
    const meshes: Mesh[] = [];
    Object.values(kit.roots).forEach((r) => r.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); }));
    expect(meshes.length).toBe(4);
    const geo = vi.spyOn(meshes[0].geometry, 'dispose'), mat = vi.spyOn(meshes[0].material as MeshStandardMaterial, 'dispose');
    kit.dispose(); kit.dispose();
    expect(geo).toHaveBeenCalledTimes(1);
    expect(mat).toHaveBeenCalledTimes(1);
    expect(Object.keys(kit.roots)).toEqual([]);
  });
  it('two loads of one set own separate kits', async () => {
    const a = await loadKit('german'), b = await loadKit('german');
    a.dispose();
    expect(Object.keys(b.roots).length).toBeGreaterThan(0);
    b.dispose();
  });
});
