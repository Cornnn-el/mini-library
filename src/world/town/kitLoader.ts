import type { Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface Kit { roots: Record<string, Object3D> }

const base = `${import.meta.env.BASE_URL}models/kit/`;
export const KIT_URLS = ['kit_shared.glb', 'kit_german.glb', 'kit_german_rows.glb'].map((f) => base + f);

let cached: Promise<Kit> | null = null;

/** Loads the three kit files once and indexes their root nodes by name. Safe to call early to preload. */
export function loadKit(): Promise<Kit> {
  cached ??= Promise.all(KIT_URLS.map((u) => new GLTFLoader().loadAsync(u))).then((gltfs) => {
    const roots: Record<string, Object3D> = {};
    for (const g of gltfs) for (const n of g.scene.children) roots[n.name] = n;
    return { roots };
  });
  cached.catch(() => { cached = null; }); // allow a retry after a failed load
  return cached;
}
