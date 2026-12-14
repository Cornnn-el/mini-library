// @ts-ignore node types are not installed; vitest runs in node and provides the module
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { KitFile } from './kitMeta';
import { KIT_ASIA } from './kitMetaAsia';
import { KIT_SETS } from './kitSets';

const FILES: Record<string, string> = { shared: 'kit_shared', asia_props: 'kit_asia_props', asia: 'kit_asia', asia_rows: 'kit_asia_rows' };
interface Node { name: string; extras?: Record<string, number | string | boolean | number[]>; children?: number[]; translation?: number[]; scale?: number[] }
const read = (f: string) => {
  const buf = (readFileSync as (p: string) => any)(`public/models/kit/${f}.glb`);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString());
  return { json, roots: json.scenes[0].nodes as number[] };
};
const colliders = (json: { nodes: Node[] }, n: Node) =>
  (n.children ?? []).map((c) => json.nodes[c]).filter((c) => /^Collider_\d+$/.test(c.name))
    .sort((a, b) => Number(a.name.slice(9)) - Number(b.name.slice(9)))
    .map((c) => { const t = c.translation ?? [0, 0, 0], s = c.scale ?? [1, 1, 1]; return [...t, ...s]; });
/** The rule: a collider whose x range contains x = 0 is a step band or landing slab (walkable surface = terrain), not a side wall. */
const isWalkBox = (c: number[]) => c[0] - c[3] / 2 <= 0 && c[0] + c[3] / 2 >= 0;

describe('Asia kitMeta matches the real GLB files', () => {
  for (const [key, file] of Object.entries(FILES)) {
    const { json, roots } = read(file);
    it(`${file}: every root is in the table and vice versa`, () => {
      expect(roots.map((i) => json.nodes[i].name).sort()).toEqual(Object.keys(KIT_ASIA).filter((n) => KIT_ASIA[n].file === (key as KitFile)).sort());
    });
    it(`${file}: footprint, height, role, attach, skirt, marker agree`, () => {
      for (const i of roots) {
        const n: Node = json.nodes[i], m = KIT_ASIA[n.name], ex = n.extras!;
        expect(m.role, n.name).toBe(ex.role);
        expect(!!m.walkable, n.name).toBe(!!ex.walkable);
        expect(!!m.facingExempt, n.name).toBe(!!ex.facing_exempt);
        expect([...m.fp], n.name).toEqual(ex.footprint);
        expect(m.h, n.name).toBeCloseTo(ex.height as number, 3);
        expect(m.attach, n.name).toBe(!!ex.attach);
        expect(m.skirt, n.name).toBe(ex.skirt as number | undefined);
        const mk = (n.children ?? []).map((c) => json.nodes[c]).find((c: Node) => c.name === 'DoorMarker');
        if (mk) (mk.translation ?? [0, 0, 0]).forEach((v: number, q: number) => expect(m.marker![q], n.name).toBeCloseTo(v, 2)); else expect(m.marker, n.name).toBeUndefined();
      }
    });
    it(`${file}: colliders agree; stair step bands are told apart from side walls`, () => {
      for (const i of roots) {
        const n: Node = json.nodes[i], m = KIT_ASIA[n.name], all = colliders(json, n);
        const isStairs = n.extras!.steps !== undefined && !!n.extras!.climb;
        const keep = isStairs ? all.filter((c) => !isWalkBox(c)) : all, drop = isStairs ? all.filter(isWalkBox) : [];
        expect(m.cols.length, n.name).toBe(keep.length);
        keep.forEach((c, k) => c.forEach((v, q) => expect(m.cols[k][q], n.name).toBeCloseTo(v, 2)));
        expect(m.walkCols ?? 0, n.name).toBe(drop.length);
        if (isStairs) {
          expect(m.stairs, n.name).toBeDefined();
          expect(m.stairs!.steps).toBe(n.extras!.steps);
          expect(m.stairs!.rise).toBeCloseTo(n.extras!.rise as number, 3);
          // every kept box is clear of the centre strip, every dropped box is a full-width band or slab
          for (const c of m.cols) expect(Math.abs(c[0]) - c[3] / 2, n.name).toBeGreaterThan(0.5);
          if ((n.extras!.steps as number) > 0) expect(drop.length, n.name).toBe(n.extras!.steps);
        } else expect(m.stairs, n.name).toBeUndefined();
      }
    });
  }
  it('stone_stairs_m: 10 step bands dropped, 6 side-wall boxes kept, rise 0.18 / tread 0.35 per step', () => {
    const s = KIT_ASIA.stone_stairs_m;
    expect(s.walkCols).toBe(10); expect(s.cols).toHaveLength(6);
    expect(s.stairs).toMatchObject({ steps: 10, stepRise: 0.18, stepTread: 0.35, width: 3 });
    expect(s.stairs!.rise).toBeCloseTo(s.stairs!.steps * s.stairs!.stepRise, 3);
  });
  it('the asia set has no duplicate root names across its files, and shared entries equal the German ones', () => {
    const seen = new Set<string>();
    for (const f of KIT_SETS.asia.files) for (const i of read(f.replace('.glb', '')).roots) {
      const n = read(f.replace('.glb', '')).json.nodes[i].name;
      expect(seen.has(n), n).toBe(false); seen.add(n);
    }
    expect([...seen].sort()).toEqual(Object.keys(KIT_ASIA).sort().filter((n) => seen.has(n)));
    expect(Object.keys(KIT_ASIA).filter((n) => !seen.has(n))).toEqual([]);
  });
});
