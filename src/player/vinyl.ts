import type { Palette } from '../db/db';
import { hash } from './art';

const S = 512, C = S / 2, R = S / 2;

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mix(hexColor: string, to: number, k: number) {
  const n = parseInt(hexColor.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * k));
  return `rgb(${ch[0]},${ch[1]},${ch[2]})`;
}

interface Opts { palette: Palette; seed: string; label: CanvasImageSource | null; hole?: string }

/** Splatter vinyl: base color, asymmetric streaks and blobs, grooves, rim, cover label. */
export function drawVinyl(canvas: HTMLCanvasElement, { palette, seed, label, hole = '#f1efe9' }: Opts) {
  const g = canvas.getContext('2d')!;
  const rnd = rng(hash(seed));
  const [base, splash] = palette;
  g.clearRect(0, 0, S, S);
  g.save();
  g.beginPath(); g.arc(C, C, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = base; g.fillRect(0, 0, S, S);

  // Splatter leans to one side so the rotation is easy to see.
  const lean = rnd() * Math.PI * 2;
  const angle = () => (rnd() < 0.7 ? lean + (rnd() + rnd() + rnd() - 1.5) * 1.6 : rnd() * Math.PI * 2);

  g.fillStyle = mix(base, 255, 0.35);
  for (let i = 0; i < 28; i++) {
    const a = angle(), r = R * (0.2 + rnd() * 0.75);
    g.globalAlpha = 0.35 + rnd() * 0.3;
    g.beginPath(); g.arc(C + Math.cos(a) * r, C + Math.sin(a) * r, 6 + rnd() * 20, 0, Math.PI * 2); g.fill();
  }

  g.fillStyle = splash;
  for (let i = 0; i < 150; i++) { // tapered streaks radiating from the center
    const a = angle(), r0 = R * (0.2 + rnd() * 0.55), len = R * (0.08 + rnd() * 0.4), w = 1.5 + rnd() * 7;
    const ux = Math.cos(a), uy = Math.sin(a), px = -uy, py = ux;
    const x0 = C + ux * r0, y0 = C + uy * r0, x1 = C + ux * (r0 + len), y1 = C + uy * (r0 + len);
    g.globalAlpha = 0.5 + rnd() * 0.45;
    g.beginPath();
    g.moveTo(x0 + px * w, y0 + py * w); g.lineTo(x1 + px * 0.4, y1 + py * 0.4);
    g.lineTo(x1 - px * 0.4, y1 - py * 0.4); g.lineTo(x0 - px * w, y0 - py * w);
    g.closePath(); g.fill();
    g.beginPath(); g.arc(x1 + ux * (3 + rnd() * 8), y1 + uy * (3 + rnd() * 8), 1 + rnd() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 40; i++) { // paint blobs made of a few overlapping circles
    const a = angle(), r = R * (0.22 + Math.pow(rnd(), 0.8) * 0.72), bx = C + Math.cos(a) * r, by = C + Math.sin(a) * r;
    g.globalAlpha = 0.6 + rnd() * 0.35;
    for (let k = 0; k < 4; k++) {
      g.beginPath(); g.arc(bx + (rnd() - 0.5) * 14, by + (rnd() - 0.5) * 14, 3 + rnd() * 11, 0, Math.PI * 2); g.fill();
    }
  }
  g.globalAlpha = 1;

  for (let r = R * 0.36; r < R * 0.96; r += 2.6) { // grooves, very low contrast
    g.strokeStyle = Math.round(r / 2.6) % 2 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.03)';
    g.lineWidth = 1;
    g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2); g.stroke();
  }
  g.restore();

  g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 5;
  g.beginPath(); g.arc(C, C, R - 2.5, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1;
  g.beginPath(); g.arc(C, C, R - 9, 0, Math.PI * 2); g.stroke();

  const LR = R * 0.28; // label: 28% of the disc diameter
  g.fillStyle = 'rgba(20,20,30,0.55)';
  g.beginPath(); g.arc(C, C, LR + 5, 0, Math.PI * 2); g.fill();
  g.save();
  g.beginPath(); g.arc(C, C, LR, 0, Math.PI * 2); g.clip();
  g.fillStyle = mix(base, 0, 0.45); g.fillRect(C - LR, C - LR, LR * 2, LR * 2);
  if (label) {
    const w = (label as ImageBitmap).width ?? (label as HTMLImageElement).naturalWidth;
    const h = (label as ImageBitmap).height ?? (label as HTMLImageElement).naturalHeight;
    if (w && h) {
      const k = Math.max((LR * 2) / w, (LR * 2) / h);
      g.drawImage(label, C - (w * k) / 2, C - (h * k) / 2, w * k, h * k);
    }
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(C, C, LR, 0, Math.PI * 2); g.stroke();

  g.fillStyle = hole; g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(C, C, 6, 0, Math.PI * 2); g.fill(); g.stroke();
}
