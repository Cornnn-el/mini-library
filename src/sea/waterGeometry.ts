import { BufferAttribute, BufferGeometry } from 'three';

/**
 * A disc of water made of rings whose spacing grows with the distance: fine near the boat where waves are seen,
 * coarse towards the horizon. About 10k triangles for the whole sea.
 */
export function waterGeometry(rings = 56, segs = 96, inner = 2, outer = 1500): BufferGeometry {
  const grow = Math.pow(outer / inner, 1 / (rings - 1));
  const pos = new Float32Array((1 + rings * segs) * 3);
  let v = 1; // vertex 0 is the center at (0,0,0)
  for (let i = 0; i < rings; i++) {
    const r = inner * Math.pow(grow, i);
    for (let s = 0; s < segs; s++) { const a = (s / segs) * Math.PI * 2; pos[v * 3] = Math.cos(a) * r; pos[v * 3 + 2] = Math.sin(a) * r; v++; }
  }
  const idx: number[] = [];
  const at = (ring: number, s: number) => 1 + ring * segs + (s % segs);
  for (let s = 0; s < segs; s++) idx.push(0, at(0, s + 1), at(0, s));
  for (let i = 0; i < rings - 1; i++) for (let s = 0; s < segs; s++) {
    idx.push(at(i, s), at(i, s + 1), at(i + 1, s));
    idx.push(at(i, s + 1), at(i + 1, s + 1), at(i + 1, s));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
