// @ts-ignore node types are not installed; vitest runs in node and provides the module
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOUSE_FRONT } from './decor';
import { KIT_MED } from './kitMetaMed';

/** HOUSE_FRONT is read off the GLB meshes: inside each band the farthest vertex beyond the trim line reaches the stored z and stays within the stored half width. */
describe('HOUSE_FRONT matches the med house meshes', () => {
  for (const [file, key] of [['kit_med', 'med'], ['kit_med_rows', 'med_rows']] as const) {
    const buf = (readFileSync as (p: string) => any)(`public/models/kit/${file}.glb`);
    const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
    const bin = buf.subarray(28 + buf.readUInt32LE(12));
    for (const r of json.scenes[0].nodes as number[]) {
      const n = json.nodes[r];
      if (!HOUSE_FRONT[n.name] || KIT_MED[n.name].file !== key) continue;
      it(`${n.name}`, () => {
        const fz = Math.max(0, ...KIT_MED[n.name].cols.map((c) => c[2] + c[5] / 2));
        const verts: number[][] = [];
        const visit = (i: number, o: number[]) => {
          const m = json.nodes[i], t = m.translation ?? [0, 0, 0], q = [o[0] + t[0], o[1] + t[1], o[2] + t[2]];
          if (m.mesh !== undefined) for (const p of json.meshes[m.mesh].primitives) {
            const a = json.accessors[p.attributes.POSITION], bv = json.bufferViews[a.bufferView], off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), st = bv.byteStride ?? 12;
            for (let k = 0; k < a.count; k++) verts.push([q[0] + bin.readFloatLE(off + k * st), q[1] + bin.readFloatLE(off + k * st + 4), q[2] + bin.readFloatLE(off + k * st + 8)]);
          }
          for (const c of m.children ?? []) if (!/^Collider|Marker/.test(json.nodes[c].name)) visit(c, q);
        };
        visit(r, [0, 0, 0]);
        for (const [hx, y0, y1, z1] of HOUSE_FRONT[n.name]) {
          const v = verts.filter((p) => p[1] >= y0 - 0.05 && p[1] <= y1 + 0.05 && p[2] > fz + 0.3);
          expect(v.length, `${n.name} band ${y0}-${y1}`).toBeGreaterThan(0);
          expect(Math.max(...v.map((p) => p[2]))).toBeCloseTo(z1, 1);
          expect(Math.max(...v.map((p) => Math.abs(p[0])))).toBeLessThanOrEqual(hx + 0.1);
        }
      });
    }
  }
});
