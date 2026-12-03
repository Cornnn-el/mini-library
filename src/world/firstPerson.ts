import { FP_EYE_HEIGHT, FP_FORWARD, FP_MAX_PITCH_DEG, VIEW_BLEND_SECONDS } from '../config';

/**
 * First-person math. Conventions match the orbit camera: yaw 0 looks north (-z), dragging right
 * lowers yaw (turns right), pitch is the look pitch (positive = up).
 */
const MAX_PITCH = (FP_MAX_PITCH_DEG * Math.PI) / 180;

export const clampLookPitch = (p: number) => Math.min(MAX_PITCH, Math.max(-MAX_PITCH, p));

export function lookDirection(yaw: number, pitch: number, out = { x: 0, y: 0, z: 0 }) {
  const c = Math.cos(pitch);
  out.x = -Math.sin(yaw) * c; out.y = Math.sin(pitch); out.z = -Math.cos(yaw) * c;
  return out;
}

/** WASD to a unit ground vector relative to the view yaw (f: forward +1/back -1, r: right +1/left -1). */
export function moveVector(yaw: number, f: number, r: number, out = { x: 0, z: 0 }) {
  const x = -Math.sin(yaw) * f + Math.cos(yaw) * r, z = -Math.cos(yaw) * f - Math.sin(yaw) * r;
  const l = Math.hypot(x, z);
  out.x = l ? x / l : 0; out.z = l ? z / l : 0;
  return out;
}

/** The model faces +z at facing 0, so looking along the view means facing yaw + pi. Strafing never changes it. */
export const bodyFacing = (yaw: number) => Math.atan2(-Math.sin(yaw), -Math.cos(yaw));

export function applyLookDrag(s: { yaw: number; pitch: number }, dx: number, dy: number, yawSpeed: number, pitchSpeed: number) {
  s.yaw -= dx * yawSpeed;
  s.pitch = clampLookPitch(s.pitch - dy * pitchSpeed);
}

export function eyePosition(px: number, pz: number, yaw: number, out = { x: 0, y: 0, z: 0 }) {
  out.x = px - Math.sin(yaw) * FP_FORWARD; out.y = FP_EYE_HEIGHT; out.z = pz - Math.cos(yaw) * FP_FORWARD;
  return out;
}

/** blend 0 = third person, 1 = first person. Linear in time; apply easeBlend for the look. */
export function stepBlend(blend: number, target: 0 | 1, dt: number, reduced: boolean, seconds = VIEW_BLEND_SECONDS) {
  if (reduced) return target;
  const d = dt / seconds;
  if (target > blend) return Math.min(1, blend + d);
  if (target < blend) return Math.max(0, blend - d);
  return blend;
}
export const easeBlend = (b: number) => b * b * (3 - 2 * b);
