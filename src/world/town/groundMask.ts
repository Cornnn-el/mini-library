import type { Town } from './generate';

export interface MaskInfo { canvas: HTMLCanvasElement; minX: number; minZ: number; size: number }

/** Square world rectangle that covers the island, the pier and a margin. */
export function maskBounds(t: Town) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of t.island) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  for (const w of t.walkable) { x0 = Math.min(x0, w.obb.minX); x1 = Math.max(x1, w.obb.maxX); z0 = Math.min(z0, w.obb.minZ); z1 = Math.max(z1, w.obb.maxZ); }
  const size = Math.max(x1 - x0, z1 - z0) + 8 * t.scale;
  return { minX: (x0 + x1) / 2 - size / 2, minZ: (z0 + z1) / 2 - size / 2, size };
}

/**
 * Rasterize the lanes and squares into one canvas the ground shader reads:
 * R = cobbled road (lanes, forecourts), G = herringbone plaza, B = land (outside is water).
 * Lanes are drawn as round-joined thick polylines over their control curve.
 */
export function rasterMask(t: Town, px = 1024): MaskInfo {
  const { minX, minZ, size } = maskBounds(t);
  const k = px / size;
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, px, px);
  const X = (x: number) => (x - minX) * k, Z = (z: number) => (z - minZ) * k;
  g.globalCompositeOperation = 'lighter';

  // land
  g.fillStyle = 'rgb(0,0,255)';
  g.beginPath();
  t.island.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
  g.closePath(); g.fill();

  // road (soft edge so the shader can break it up with noise)
  const soft = (draw: (c: CanvasRenderingContext2D) => void) => {
    const tmp = document.createElement('canvas');
    tmp.width = tmp.height = px;
    const tg = tmp.getContext('2d')!;
    const prev = g.filter;
    draw(tg);
    g.filter = 'blur(3px)';
    g.drawImage(tmp, 0, 0);
    g.filter = prev || 'none';
  };
  soft((tg) => {
    tg.strokeStyle = 'rgb(255,0,0)'; tg.fillStyle = 'rgb(255,0,0)';
    tg.lineJoin = 'round'; tg.lineCap = 'round';
    for (const l of t.lanes) {
      tg.lineWidth = (l.half * 2 + 0.5 * t.scale) * k;
      tg.beginPath();
      for (let i = 0; i < l.curve.xs.length; i++) (i ? tg.lineTo : tg.moveTo).call(tg, X(l.curve.xs[i]), Z(l.curve.zs[i]));
      tg.stroke();
    }
    for (const d of [t.plaza, ...t.forecourts]) { tg.beginPath(); tg.arc(X(d.x), Z(d.z), Math.max(0, d.r + 0.25 * t.scale) * k, 0, 6.3); tg.fill(); }
  });
  soft((tg) => {
    tg.fillStyle = 'rgb(0,255,0)';
    tg.beginPath(); tg.arc(X(t.plaza.x), Z(t.plaza.z), Math.max(0, t.plaza.r - 0.4 * t.scale) * k, 0, 6.3); tg.fill();
  });
  g.globalCompositeOperation = 'source-over';
  return { canvas: c, minX, minZ, size };
}
