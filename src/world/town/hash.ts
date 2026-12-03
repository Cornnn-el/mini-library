import type { Obb } from './obb';

/** Uniform grid broadphase. Query returns each box once, without allocating. */
export class SpatialHash {
  private cells = new Map<number, Obb[]>();
  private stamp = 0;
  constructor(private cell = 4) {}

  private key(ix: number, iz: number) { return (ix + 8192) * 16384 + (iz + 8192); }

  insert(o: Obb) {
    const c = this.cell;
    const x0 = Math.floor(o.minX / c), x1 = Math.floor(o.maxX / c);
    const z0 = Math.floor(o.minZ / c), z1 = Math.floor(o.maxZ / c);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this.key(ix, iz);
      const list = this.cells.get(k);
      if (list) list.push(o); else this.cells.set(k, [o]);
    }
  }

  query(minX: number, minZ: number, maxX: number, maxZ: number, out: Obb[]): Obb[] {
    out.length = 0;
    const c = this.cell, st = ++this.stamp;
    const x0 = Math.floor(minX / c), x1 = Math.floor(maxX / c);
    const z0 = Math.floor(minZ / c), z1 = Math.floor(maxZ / c);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const list = this.cells.get(this.key(ix, iz));
      if (!list) continue;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (o.mark === st) continue;
        o.mark = st;
        out.push(o);
      }
    }
    return out;
  }
}
