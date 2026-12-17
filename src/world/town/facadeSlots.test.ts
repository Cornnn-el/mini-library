// @ts-ignore node types are not installed; vitest runs in node and provides the module
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASIA_LAYOUT } from '../layouts/asia';
import { GERMAN_LAYOUT } from '../layouts/german';
import { MED_LAYOUT } from '../layouts/med';
import { HOUSE_FRONT, decorViolations } from './decor';
import { NOMINAL, deriveFacadeSlots, facadeParts, type Glb } from './facadeDerive';
import { FACADE_SLOTS } from './facadeSlots';
import { generateTown } from './generate';
import { frontZ } from './kitMeta';
import { KIT_MED } from './kitMetaMed';
import { KIT_SETS } from './kitSets';

const load = (f: string): Glb => {
  const buf = (readFileSync as (p: string) => any)(`public/models/kit/${f}.glb`);
  return { json: JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString()), bin: buf.subarray(28 + buf.readUInt32LE(12)) };
};
const glbs = { med: load('kit_med'), med_rows: load('kit_med_rows') } as const;

describe('FACADE_SLOTS against the real meshes', () => {
  it('has a table row for each of the 14 house models of HOUSE_FRONT', () => { expect(Object.keys(FACADE_SLOTS).sort()).toEqual(Object.keys(HOUSE_FRONT).sort()); });
  for (const name of Object.keys(FACADE_SLOTS)) {
    const meta = KIT_MED[name], g = glbs[meta.file as 'med' | 'med_rows'], front = frontZ(name, KIT_MED);
    it(`${name}: the table is what the meshes give`, () => { expect(FACADE_SLOTS[name]).toEqual(deriveFacadeSlots(g, name, front, meta.fp[0] / 2)); });
    it(`${name}: window slots sit in the gap between two shutters, door slots beside a door, all clear of the porch boxes`, () => {
      const sh = facadeParts(g, name, 'shutter', front), doors = facadeParts(g, name, 'door', front), s = FACADE_SLOTS[name];
      for (const [x, y, w] of [...(s.balcony ?? []), ...(s.awning ?? [])]) {
        const atDoor = doors.some((d) => Math.abs((d.x0 + d.x1) / 2 - x) < 0.01);
        if (atDoor) continue;
        const row = sh.filter((b) => Math.abs(b.y1 + 0.05 - y) < 0.01 || Math.abs(b.y1 - 0.1 - y) < 0.01 || Math.abs(b.y0 - y) < 0.01);
        expect(row.some((b) => Math.abs(b.x1 - (x - w / 2)) < 0.05), `${name} left shutter of slot ${x},${y}`).toBe(true);
        expect(row.some((b) => Math.abs(b.x0 - (x + w / 2)) < 0.05), `${name} right shutter of slot ${x},${y}`).toBe(true);
        expect(row.some((b) => b.x1 > x - w / 2 + 0.06 && b.x0 < x + w / 2 - 0.06), `${name} ${x},${y},${w} opening free of shutters`).toBe(false);
      }
      for (const [x, y] of s.lantern ?? []) expect(doors.some((d) => d.y0 < 0.5 && (Math.abs(x - (d.x0 - 0.55)) < 0.01 || Math.abs(x - (d.x1 + 0.55)) < 0.01)), `${name} lantern ${x},${y} beside a door`).toBe(true);
      for (const kind of ['balcony', 'awning', 'lantern', 'sign', 'plaque'] as const) for (const [x, y] of s[kind] ?? []) {
        const n = NOMINAL[kind];
        expect(Math.abs(x) + n.hw, `${name} ${kind} inside the facade`).toBeLessThanOrEqual(meta.fp[0] / 2 - 0.05);
        for (const [hx, y0, y1] of HOUSE_FRONT[name]) expect(Math.abs(x) - n.hw < hx && y0 < y + n.up && y1 > y - n.dn, `${name} ${kind} ${x},${y} clear of porch ${y0}-${y1}`).toBe(false);
      }
    });
  }
});

describe('the Italy facades', () => {
  const t = generateTown(MED_LAYOUT, 1), meta = KIT_SETS.med.table;
  const rows = t.placed.filter((p) => p.tag === 'row' || p.tag === 'cap');
  const carries = (h: (typeof rows)[number], re: RegExp) => t.placed.some((p) => p.tag === 'attach' && re.test(p.kit) && (() => {
    const dx = p.x - h.x, dz = p.z - h.z, lx = dx * Math.cos(h.rotY) - dz * Math.sin(h.rotY), lz = dx * Math.sin(h.rotY) + dz * Math.cos(h.rotY);
    return Math.abs(lx) <= meta[h.kit].fp[0] / 2 && Math.abs(lz - frontZ(h.kit, meta)) < 0.3;
  })());
  const share = (re: RegExp) => rows.filter((h) => carries(h, re)).length / rows.length;
  it('at least 40% of the row facades carry an iron balcony', () => { expect(share(/^balcony_iron/)).toBeGreaterThanOrEqual(0.4); });
  it('about a quarter carry an awning, and most doors a wall lantern', () => {
    expect(share(/^awning_/)).toBeGreaterThanOrEqual(0.2);
    expect(share(/^wall_lantern/)).toBeGreaterThanOrEqual(0.6);
  });
  it('there are hanging signs and plaques', () => {
    expect(t.placed.filter((p) => p.kit === 'hanging_sign_iron').length).toBeGreaterThan(0);
    expect(t.placed.filter((p) => p.kit === 'seahorse_plaque').length).toBeGreaterThan(0);
  });
  it('no attachable meets a pergola or porch', () => {
    expect(decorViolations(t)).toEqual([]);
  });
  it('is off for the German and Asia towns', () => { expect(GERMAN_LAYOUT.facadeSlots).toBeUndefined(); expect(ASIA_LAYOUT.facadeSlots).toBeUndefined(); });
});
