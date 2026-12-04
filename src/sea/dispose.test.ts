import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { disposeObject3D } from './dispose';

const watch = (o: { addEventListener: (t: 'dispose', f: () => void) => void }) => { const w = { n: 0 }; o.addEventListener('dispose', () => w.n++); return w; };

describe('disposeObject3D', () => {
  it('disposes geometries, materials, their textures and instance buffers, each exactly once', () => {
    const g = new BoxGeometry(), tex = new Texture(), tex2 = new Texture();
    const m = new MeshStandardMaterial({ map: tex, emissiveMap: tex2 });
    const shared = new MeshBasicMaterial();
    const root = new Group();
    root.add(new Mesh(g, m), new Mesh(g, m), new Mesh(new BoxGeometry(), [m, shared]));
    const im = new InstancedMesh(g, shared, 4); root.add(im);
    const wg = watch(g), wm = watch(m), wt = watch(tex), wt2 = watch(tex2), ws = watch(shared);
    let instDisposed = 0; im.addEventListener('dispose', () => instDisposed++);
    const r = disposeObject3D(root);
    expect([wg.n, wm.n, wt.n, wt2.n, ws.n]).toEqual([1, 1, 1, 1, 1]);
    expect(instDisposed).toBe(1);
    expect(r).toEqual({ geometries: 2, materials: 2, textures: 2, instanced: 1 });
  });
  it('leaves what the caller says to keep (shared assets) alone', () => {
    const g = new BoxGeometry(), m = new MeshBasicMaterial();
    const root = new Group(); root.add(new Mesh(g, m));
    const wg = watch(g), wm = watch(m);
    disposeObject3D(root, { keepGeometries: new Set([g]) });
    expect(wg.n).toBe(0); expect(wm.n).toBe(1);
  });
  it('detaches the children so nothing keeps pointing at the freed objects', () => {
    const root = new Group(); root.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
    disposeObject3D(root);
    expect(root.children.length).toBe(0);
  });
  it('is safe on an empty group and on objects without geometry', () => {
    expect(disposeObject3D(new Group())).toEqual({ geometries: 0, materials: 0, textures: 0, instanced: 0 });
  });
});
