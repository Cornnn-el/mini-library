/**
 * Reads the mounting slots of a med house model out of its GLB meshes. Used by facadeSlots.test.ts to check the FACADE_SLOTS table against the
 * real files, and to regenerate that table when the kit changes; the app itself never imports this file.
 *
 * Method: the shutters are the one mesh part that marks each window, so a window is the gap between two neighbouring shutters of one floor
 * (0.7 to 1.3 m wide); doors are the door material; whatever is left of a floor's width is blank wall. A slot is kept only when the nominal
 * box of the kit that would hang there is clear of the HOUSE_FRONT boxes (the pergolas and porches the meshes build out).
 */
import { HOUSE_FRONT } from './decor';

export interface Bin { readFloatLE(o: number): number; readUInt32LE(o: number): number; readUInt16LE(o: number): number }
export interface Glb { json: any; bin: Bin }
export type Slot = [number, number, number];
export interface Slots { balcony: Slot[]; awning: Slot[]; lantern: Slot[]; sign: Slot[]; plaque: Slot[] }
interface Box { x0: number; x1: number; y0: number; y1: number }

/** Nominal box of the kit hung at a slot: half width, below the origin, above the origin, depth from the wall plane. */
export const NOMINAL = {
  balcony: { hw: 0.7, dn: 0.52, up: 1.02, depth: 0.9 }, awning: { hw: 1.2, dn: 0.22, up: 0.62, depth: 1.1 }, lantern: { hw: 0.3, dn: 0.15, up: 0.6, depth: 0.7 },
  sign: { hw: 0.7, dn: 0.1, up: 0.97, depth: 0.8 }, plaque: { hw: 0.5, dn: 0.05, up: 1.45, depth: 0.15 },
} as const;
/** The upper floors start here; a window sitting lower belongs to the ground floor. */
const GROUND_TOP = 2.8;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Connected parts of one material of a house (front-facing vertices only), merged where their boxes touch. */
export function facadeParts(g: Glb, house: string, material: string, front: number): Box[] {
  const { json, bin } = g;
  const root = json.scenes[0].nodes.find((i: number) => json.nodes[i].name === house);
  const raw: { mn: number[]; mx: number[] }[] = [];
  const visit = (i: number, o: number[]) => {
    const n = json.nodes[i], t = n.translation ?? [0, 0, 0], q = [o[0] + t[0], o[1] + t[1], o[2] + t[2]];
    if (n.mesh !== undefined) for (const p of json.meshes[n.mesh].primitives) {
      if (json.materials[p.material].name !== material) continue;
      const a = json.accessors[p.attributes.POSITION], bv = json.bufferViews[a.bufferView], off = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), st = bv.byteStride ?? 12;
      const V: number[][] = [];
      for (let k = 0; k < a.count; k++) V.push([q[0] + bin.readFloatLE(off + k * st), q[1] + bin.readFloatLE(off + k * st + 4), q[2] + bin.readFloatLE(off + k * st + 8)]);
      const ia = json.accessors[p.indices], ibv = json.bufferViews[ia.bufferView], ioff = (ibv.byteOffset ?? 0) + (ia.byteOffset ?? 0);
      const idx: number[] = [];
      for (let k = 0; k < ia.count; k++) idx.push(ia.componentType === 5125 ? bin.readUInt32LE(ioff + k * 4) : bin.readUInt16LE(ioff + k * 2));
      const par = V.map((_, k) => k), find = (x: number) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      for (let k = 0; k < idx.length; k += 3) for (let j = 1; j < 3; j++) { const a0 = find(idx[k]), b = find(idx[k + j]); if (a0 !== b) par[b] = a0; }
      const groups = new Map<number, number[][]>();
      for (const v of new Set(idx)) { const r = find(v); (groups.get(r) ?? groups.set(r, []).get(r)!).push(V[v]); }
      for (const vs of groups.values()) {
        const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
        for (const v of vs) for (let c = 0; c < 3; c++) { mn[c] = Math.min(mn[c], v[c]); mx[c] = Math.max(mx[c], v[c]); }
        raw.push({ mn, mx });
      }
    }
    for (const c of json.nodes[i].children ?? []) visit(c, q);
  };
  visit(root, [0, 0, 0]);
  const bs = raw.filter((b) => b.mn[2] >= front - 0.1 && b.mx[2] <= front + 0.3).map((b) => ({ x0: b.mn[0], x1: b.mx[0], y0: b.mn[1], y1: b.mx[1] }));
  for (let ch = true; ch;) {
    ch = false;
    for (let i = 0; i < bs.length && !ch; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j];
      if (a.x0 <= b.x1 + 0.03 && b.x0 <= a.x1 + 0.03 && a.y0 <= b.y1 + 0.03 && b.y0 <= a.y1 + 0.03) {
        a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1);
        bs.splice(j, 1); ch = true; break;
      }
    }
  }
  return bs.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
}

export function deriveFacadeSlots(g: Glb, house: string, front: number, halfWidth: number): Slots {
  const shutters = facadeParts(g, house, 'shutter', front), doors = facadeParts(g, house, 'door', front);
  const rows = new Map<string, Box[]>();
  for (const s of shutters) { const k = `${s.y0.toFixed(1)}/${s.y1.toFixed(1)}`; (rows.get(k) ?? rows.set(k, []).get(k)!).push(s); }
  const windows: { cx: number; y0: number; y1: number; w: number }[] = [], blanks: { cx: number; y0: number; y1: number; w: number }[] = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.x0 - b.x0);
    for (let i = 0; i + 1 < row.length; i++) {
      const gap = row[i + 1].x0 - row[i].x1, cx = (row[i].x1 + row[i + 1].x0) / 2;
      if (gap >= 0.7 && gap <= 1.3) windows.push({ cx, y0: row[i].y0, y1: row[i].y1, w: gap });
      else if (gap > 1.3 && !doors.some((d) => d.x0 > row[i].x1 - 0.05 && d.x1 < row[i + 1].x0 + 0.05 && d.y0 < row[i].y1 && d.y1 > row[i].y0)) blanks.push({ cx, y0: row[i].y0, y1: row[i].y1, w: gap - 0.2 });
    }
  }
  const out: Slots = { balcony: [], awning: [], lantern: [], sign: [], plaque: [] };
  const clear = (kind: keyof typeof NOMINAL, cx: number, y: number) => {
    const n = NOMINAL[kind];
    if (Math.abs(cx) + n.hw > halfWidth - 0.05) return false;
    return !(HOUSE_FRONT[house] ?? []).some(([hx, by0, by1, z1]) => z1 > front - 0.05 && Math.abs(cx) - n.hw < hx && by0 < y + n.up && by1 > y - n.dn);
  };
  /** `ys`: heights tried in order; the first one clear of the porch boxes is the slot. */
  const add = (kind: keyof Slots, cx: number, ys: number | number[], w: number, all = false) => {
    const ok = [ys].flat().filter((v) => clear(kind, cx, v));
    for (const y of all ? ok : ok.slice(0, 1)) out[kind].push([r2(cx), r2(y), r2(w)]);
  };
  for (const w of windows) w.y0 >= GROUND_TOP ? add('balcony', w.cx, w.y0, w.w) : add('awning', w.cx, [w.y1 + 0.05, w.y1 - 0.1], w.w);
  for (const d of doors) {
    if (d.y0 > 1.5) { add('balcony', (d.x0 + d.x1) / 2, d.y0, d.x1 - d.x0); continue; } // a door on an upper floor opens onto a balcony
    add('awning', (d.x0 + d.x1) / 2, [d.y1 + 0.15, d.y1 + 0.05, d.y1 - 0.1], d.x1 - d.x0);
    // two heights per side: above the shutters, and lower down so a door awning can hang over the lantern
    add('lantern', d.x0 - 0.55, [d.y1 + 0.1, d.y1 - 1], 0.6, true); add('lantern', d.x1 + 0.55, [d.y1 + 0.1, d.y1 - 1], 0.6, true);
    add('sign', d.x0 - 1, 2.45, 1.4); add('sign', d.x1 + 1, 2.45, 1.4); // a sign hangs above the shutters, beside the door
  }
  for (const b of blanks) b.y0 < GROUND_TOP ? add('sign', b.cx, 2.5, b.w) : add('plaque', b.cx, b.y0, b.w);
  return out;
}
