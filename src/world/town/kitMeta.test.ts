// @ts-ignore node types are not installed; vitest runs in node and provides the module
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KIT, type KitFile } from './kitMeta';

const FILES: Partial<Record<KitFile, string>> = { shared: 'kit_shared', german: 'kit_german', rows: 'kit_german_rows' };

/** The static table must match the real GLB roots (extras and Collider_n empties). */
describe('kitMeta matches the GLB files', () => {
  for (const [key, file] of Object.entries(FILES) as [KitFile, string][]) {
    const buf = (readFileSync as (p: string) => any)(`public/models/kit/${file}.glb`);
    const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
    const roots: string[] = json.scenes[0].nodes.map((i: number) => json.nodes[i].name);
    it(`${file}: every root is in the table and vice versa`, () => {
      expect(roots.sort()).toEqual(Object.keys(KIT).filter((n) => KIT[n].file === key).sort());
    });
    it(`${file}: footprint, height, role and colliders agree`, () => {
      for (const i of json.scenes[0].nodes) {
        const n = json.nodes[i], m = KIT[n.name];
        expect(m.role, n.name).toBe(n.extras.role);
        expect(!!m.walkable, n.name).toBe(!!n.extras.walkable);
        expect(!!m.facingExempt, n.name).toBe(!!n.extras.facing_exempt);
        if (n.extras.footprint) expect([...m.fp], n.name).toEqual(n.extras.footprint);
        const cols = (n.children ?? []).map((c: number) => json.nodes[c]).filter((c: { name: string }) => /^Collider_\d+$/.test(c.name));
        expect(m.cols.length, n.name).toBe(cols.length);
        cols.forEach((c: { translation?: number[]; scale?: number[] }, idx: number) => {
          const t = c.translation ?? [0, 0, 0], s = c.scale ?? [1, 1, 1];
          [...t, ...s].forEach((v, q) => expect(m.cols[idx][q], n.name).toBeCloseTo(v, 2));
        });
      }
    });
  }
});
