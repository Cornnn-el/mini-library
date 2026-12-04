/** The sea surface as a few travelling sine waves. The water shader uses the same numbers, so the boat rides what you see. */
export const WAVE_AMPLITUDE = 0.32;

export interface WaveTerm { k: number; dx: number; dz: number; speed: number; amp: number }
export const WAVE_TERMS: readonly WaveTerm[] = [
  { k: 2 * Math.PI / 17, dx: 0.8, dz: 0.6, speed: 1.1, amp: 0.5 * WAVE_AMPLITUDE },
  { k: 2 * Math.PI / 7.5, dx: -0.4, dz: 0.92, speed: 1.5, amp: 0.3 * WAVE_AMPLITUDE },
  { k: 2 * Math.PI / 3.6, dx: 0.97, dz: -0.24, speed: 2.1, amp: 0.2 * WAVE_AMPLITUDE },
];

export function waveHeight(x: number, z: number, t: number): number {
  let h = 0;
  for (const w of WAVE_TERMS) h += w.amp * Math.sin(w.k * (w.dx * x + w.dz * z) - w.speed * t);
  return h;
}

/** Pitch (bow up positive) and roll (right side down positive) of a hull of `len` meters at a heading. */
export function waveTilt(x: number, z: number, heading: number, t: number, len: number) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const rx = fz, rz = -fx;
  const wide = len * 0.45;
  const pitch = Math.atan2(waveHeight(x + fx * len / 2, z + fz * len / 2, t) - waveHeight(x - fx * len / 2, z - fz * len / 2, t), len);
  const roll = Math.atan2(waveHeight(x - rx * wide / 2, z - rz * wide / 2, t) - waveHeight(x + rx * wide / 2, z + rz * wide / 2, t), wide);
  return { pitch, roll };
}
