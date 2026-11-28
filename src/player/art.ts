import { PLAYER } from '../config';
import type { Palette } from '../db/db';

const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/jpeg', 0.9));

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Downscale a cover so Dexie stays small. */
export async function normalizeCover(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, PLAYER.coverMax / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return toBlob(c);
}

/** Gradient cover derived from the title, for tracks without embedded art. */
export async function generateCover(title: string): Promise<Blob> {
  const h = hash(title || 'untitled');
  const h1 = h % 360, h2 = (h1 + 45 + ((h >> 8) % 90)) % 360;
  const S = PLAYER.coverMax;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, S, S);
  gr.addColorStop(0, `hsl(${h1} 58% 70%)`);
  gr.addColorStop(1, `hsl(${h2} 62% 48%)`);
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 3; i++) {
    const x = ((h >> (i * 5)) & 31) / 31 * S, y = ((h >> (i * 5 + 3)) & 31) / 31 * S;
    const rg = g.createRadialGradient(x, y, 0, x, y, S * 0.55);
    rg.addColorStop(0, 'rgba(255,255,255,0.28)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, S, S);
  }
  const letter = (title.trim()[0] ?? '♪').toUpperCase();
  try { await document.fonts.load(`700 ${S / 2}px Alegreya`); } catch { /* fall back to Georgia */ }
  g.font = `700 ${S * 0.55}px Alegreya, Georgia, serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(255,255,255,0.38)';
  g.fillText(letter, S / 2, S / 2 + S * 0.04);
  return toBlob(c);
}

const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Two dominant colors: shrink to 32x32, bucket pixels, favour saturated ones. */
export async function extractPalette(blob: Blob): Promise<Palette> {
  try {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bmp, 0, 0, 32, 32);
    bmp.close();
    const px = g.getImageData(0, 0, 32, 32).data;
    const buckets = new Map<number, { w: number; r: number; g: number; b: number }>();
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 128) continue;
      const r = px[i], gg = px[i + 1], b = px[i + 2];
      const sat = (Math.max(r, gg, b) - Math.min(r, gg, b)) / 255;
      const w = 1 + sat * 2;
      const key = ((r >> 4) << 8) | ((gg >> 4) << 4) | (b >> 4);
      const e = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 };
      e.w += w; e.r += r * w; e.g += gg * w; e.b += b * w;
      buckets.set(key, e);
    }
    const list = [...buckets.values()].sort((a, b) => b.w - a.w).map((e) => [e.r / e.w, e.g / e.w, e.b / e.w]);
    if (!list.length) return PLAYER.fallbackPalette;
    const first = list[0];
    let second = list.find((c2) => dist(first, c2) > 90);
    if (!second) {
      const light = (first[0] + first[1] + first[2]) / 3 < 140;
      second = first.map((v) => (light ? v + (255 - v) * 0.6 : v * 0.55));
    }
    return [hex(first[0], first[1], first[2]), hex(second[0], second[1], second[2])];
  } catch {
    return PLAYER.fallbackPalette;
  }
}
