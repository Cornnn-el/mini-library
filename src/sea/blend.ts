import { Color } from 'three';
import { FOG, NEUTRAL_SEA, SEA } from '../config';
import type { Theme } from '../themes/themes';

/** Everything at sea that a theme tints. Plain data plus Colors, so blending is just lerps into existing objects. */
export class Look {
  sky = [new Color(), new Color(), new Color()];
  fog = new Color(); hemiSky = new Color(); hemiGround = new Color(); sun = new Color(); water = new Color();
  fogNear = 0; fogFar = 0; hemi = 0; sunI = 0;
  sunPos: [number, number, number] = [0, 0, 0];
}

const cache = new Map<string, Look>();
let neutral: Look | null = null;

/** The look of a theme as seen from the sea (cached, built once per theme). */
export function lookOf(t: Theme): Look {
  let l = cache.get(t.id);
  if (l) return l;
  l = new Look();
  t.sky.forEach((c, i) => l!.sky[i].set(c));
  l.fog.set(t.fog.color); l.hemiSky.set(t.light.hemiSky); l.hemiGround.set(t.light.hemiGround);
  l.sun.set(t.light.sun); l.water.set(t.water);
  // The town fog is tight; at sea the theme only scales the open-sea distances (misty themes are foggier, clear ones clearer).
  const f = Math.min(1.4, Math.max(0.7, t.fog.near / FOG.near));
  l.fogNear = SEA.fogNear * f; l.fogFar = SEA.fogFar * f;
  l.hemi = t.light.hemi; l.sunI = t.light.sunIntensity; l.sunPos = [...t.light.sunPos];
  cache.set(t.id, l);
  return l;
}

export function neutralLook(): Look {
  if (neutral) return neutral;
  const n = NEUTRAL_SEA, l = (neutral = new Look());
  n.sky.forEach((c, i) => l.sky[i].set(c));
  l.fog.set(n.fog); l.hemiSky.set(n.hemiSky); l.hemiGround.set(n.hemiGround); l.sun.set(n.sun); l.water.set(n.water);
  l.fogNear = SEA.fogNear; l.fogFar = SEA.fogFar; l.hemi = n.hemi; l.sunI = n.sunIntensity; l.sunPos = [...n.sunPos];
  return l;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const raws = new Float64Array(8);
/** 0 when `x` is below -DOMINANCE, 1 above +DOMINANCE: how much one island shadows another that is clearly weaker. */
const DOMINANCE = 0.35;
const shadow = (x: number) => smooth(-1, 1, x / DOMINANCE);

/**
 * Weights of the nearest islands, written into `w` and `idx` (no allocation). Returns how many contribute (at most
 * `maxN`, nearest first). Each island starts with its smoothstep share (1 inside `nearM`, 0 beyond `farM`) and is
 * shadowed by clearly stronger neighbours, so inside `nearM` of a dock that island gets exactly 1 and the others 0,
 * and the weights stay continuous when the nearest island changes. The open-sea neutral weight is 1 - sum(w).
 */
export function blendWeights(dist: ArrayLike<number>, count: number, farM: number, nearM: number, maxN: number, w: number[], idx: number[]): number {
  let k = 0, last = -1, lastD = -Infinity;
  while (k < maxN) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < count; i++) {
      const d = dist[i];
      if (d >= farM || d < lastD || (d === lastD && i <= last)) continue; // out of range, or already taken
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) break;
    idx[k] = best; raws[k] = 1 - smooth(nearM, farM, bd); k++;
    last = best; lastD = bd;
  }
  let sum = 0;
  for (let i = 0; i < k; i++) {
    let e = raws[i];
    for (let j = 0; j < k; j++) if (j !== i) e *= 1 - raws[j] * shadow(raws[j] - raws[i]);
    w[i] = e; sum += e;
  }
  if (sum > 1) for (let i = 0; i < k; i++) w[i] /= sum;
  return k;
}

/** out = neutral*(1 - sum w) + sum look[idx[j]]*w[j], by sequential lerps. */
export function blendLook(out: Look, base: Look, looks: readonly Look[], idx: readonly number[], w: readonly number[], k: number): Look {
  copyLook(out, base);
  let acc = 1;
  for (let j = 0; j < k; j++) acc -= w[j];
  for (let j = 0; j < k; j++) {
    acc += w[j];
    const t = acc > 0 ? w[j] / acc : 0, l = looks[idx[j]];
    for (let i = 0; i < 3; i++) out.sky[i].lerp(l.sky[i], t);
    out.fog.lerp(l.fog, t); out.hemiSky.lerp(l.hemiSky, t); out.hemiGround.lerp(l.hemiGround, t); out.sun.lerp(l.sun, t); out.water.lerp(l.water, t);
    out.fogNear += (l.fogNear - out.fogNear) * t; out.fogFar += (l.fogFar - out.fogFar) * t;
    out.hemi += (l.hemi - out.hemi) * t; out.sunI += (l.sunI - out.sunI) * t;
    for (let i = 0; i < 3; i++) out.sunPos[i] += (l.sunPos[i] - out.sunPos[i]) * t;
  }
  return out;
}

function copyLook(o: Look, s: Look) {
  for (let i = 0; i < 3; i++) o.sky[i].copy(s.sky[i]);
  o.fog.copy(s.fog); o.hemiSky.copy(s.hemiSky); o.hemiGround.copy(s.hemiGround); o.sun.copy(s.sun); o.water.copy(s.water);
  o.fogNear = s.fogNear; o.fogFar = s.fogFar; o.hemi = s.hemi; o.sunI = s.sunI;
  o.sunPos[0] = s.sunPos[0]; o.sunPos[1] = s.sunPos[1]; o.sunPos[2] = s.sunPos[2];
}

/** The look the sea scene shows right now. SeaLook writes it every frame; Water reads it. */
export const seaLook = new Look();
