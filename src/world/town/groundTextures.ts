import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { mulberry32 } from './rng';

/** World size of one repeat of each tile, in meters. The shader divides world x/z by these. */
export const COBBLE_TILE = 4;
export const HERRING_TILE = 3.2;
export const GRASS_TILE = 6;

const canvas = (n: number) => {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return c;
};
const tex = (c: HTMLCanvasElement) => {
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = SRGBColorSpace;
  return t;
};
const grey = (v: number, warm = 0) => `rgb(${v + warm},${v + warm * 0.6},${v})`;

/** Irregular cobblestones in running bond, ~25 cm stones: 512 px per 4 m = 128 px/m. */
export function makeCobbleTile(): CanvasTexture {
  const N = 512, rows = 16, rh = N / rows;
  const c = canvas(N), g = c.getContext('2d')!, r = mulberry32(11);
  g.fillStyle = '#4b4650'; g.fillRect(0, 0, N, N);
  for (let y = 0; y < rows; y++) {
    // stone widths for this row, stretched so they close exactly at the tile edge (seamless)
    const ws: number[] = [];
    let sum = 0;
    while (sum < N - 20) { const w = 24 + r() * 16; ws.push(w); sum += w; }
    const k = N / sum;
    let x = 0;
    for (const w0 of ws) {
      const w = w0 * k, v = (95 + r() * 70) | 0;
      g.fillStyle = grey(v, 6);
      g.beginPath(); g.roundRect(x + 1.5, y * rh + 1.5, w - 3, rh - 3, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.10)'; // lit upper edge
      g.beginPath(); g.roundRect(x + 3, y * rh + 3, w - 8, 4, 2); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.12)'; // shaded lower edge
      g.beginPath(); g.roundRect(x + 4, y * rh + rh - 7, w - 8, 3, 2); g.fill();
      x += w;
    }
  }
  for (let i = 0; i < 1800; i++) { // fine grit
    g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.05})`;
    g.fillRect(r() * N, r() * N, 2, 2);
  }
  return tex(c);
}

/** True herringbone: 2x1 bricks, H where (x-y)%4==0 and V where (x-y)%4==3 on a 16-cell tile (20 cm cells). */
export function makeHerringboneTile(): CanvasTexture {
  const N = 512, cells = 16, s = N / cells;
  const c = canvas(N), g = c.getContext('2d')!, r = mulberry32(23);
  g.fillStyle = '#4e4650'; g.fillRect(0, 0, N, N);
  const brick = (x: number, y: number, h: boolean) => {
    const v = (120 + r() * 60) | 0;
    g.fillStyle = grey(v, 14);
    const w = h ? 2 * s : s, hh = h ? s : 2 * s;
    for (const ox of [0, -N]) for (const oy of [0, -N]) { // draw wrapped copies so the tile stays seamless
      g.beginPath(); g.roundRect(x * s + 1.5 + ox, y * s + 1.5 + oy, w - 3, hh - 3, 4); g.fill();
    }
  };
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    const d = (((x - y) % 4) + 4) % 4;
    if (d === 0) brick(x, y, true);
    else if (d === 3) brick(x, y, false);
  }
  for (let i = 0; i < 1200; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.05})`;
    g.fillRect(r() * N, r() * N, 2, 2);
  }
  return tex(c);
}

/** Soft grass: grayscale-green noise that the theme tints. */
export function makeGrassTile(): CanvasTexture {
  const N = 512;
  const c = canvas(N), g = c.getContext('2d')!, r = mulberry32(5);
  g.fillStyle = 'rgb(205,225,175)'; g.fillRect(0, 0, N, N);
  const blob = (x: number, y: number, rad: number, col: string) => {
    for (const ox of [0, -N, N]) for (const oy of [0, -N, N]) {
      g.fillStyle = col; g.beginPath(); g.arc(x + ox, y + oy, rad, 0, 6.3); g.fill();
    }
  };
  for (let i = 0; i < 260; i++) blob(r() * N, r() * N, 14 + r() * 30, `rgba(${(r() < 0.5 ? 170 : 235) | 0},${(200 + r() * 45) | 0},${(140 + r() * 40) | 0},0.16)`);
  for (let i = 0; i < 5000; i++) { // blades
    const x = r() * N, y = r() * N, l = 5 + r() * 8;
    g.strokeStyle = `rgba(${(120 + r() * 80) | 0},${(170 + r() * 70) | 0},${(90 + r() * 60) | 0},0.45)`;
    g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - l); g.stroke();
  }
  return tex(c);
}

/** Dark irregular flagstone slabs for the hill town's lanes (seamless 512 px tile). */
export function makeFlagTile(): CanvasTexture {
  const N = 512, c = canvas(N), g = c.getContext('2d')!, r = mulberry32(23);
  g.fillStyle = '#2f3234'; g.fillRect(0, 0, N, N);
  const rows = [0, 118, 250, 372, N];
  for (let y = 0; y < rows.length - 1; y++) {
    const ws: number[] = [];
    let sum = 0;
    while (sum < N - 60) { const w = 70 + r() * 90; ws.push(w); sum += w; }
    const k = N / sum;
    let x = 0;
    for (const w0 of ws) {
      const w = w0 * k, h = rows[y + 1] - rows[y], v = (78 + r() * 36) | 0;
      g.fillStyle = grey(v, 5);
      g.beginPath(); g.roundRect(x + 3, rows[y] + 3, w - 6, h - 6, 10); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.roundRect(x + 6, rows[y] + 6, w - 14, 5, 2); g.fill();
      x += w;
    }
  }
  for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + r() * 0.05})`; g.fillRect(r() * N, r() * N, 2, 2); }
  return tex(c);
}
