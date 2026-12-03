import { Vector3 } from 'three';
import { CAMERA } from '../config';

// Mutable state shared between useFrame loops (no React re-renders).
export const view = { yaw: 0, pitch: CAMERA.pitch, dist: CAMERA.dist };
export const playerPos = new Vector3();
export const motion = { moving: false, running: false };
/** Camera as actually placed after the wall check (smoothed). */
export const camState = { dist: CAMERA.dist, pitch: CAMERA.pitch, x: 0, y: 0, z: 0 };
/** First person: look pitch (positive = up) and the 0..1 blend between third (0) and first (1) person. */
export const fp = { pitch: 0, blend: 0 };
/** Numbers for the debug overlay, refreshed a few times per second. */
export const debugStats = { fps: 0, triangles: 0, calls: 0, colliders: 0, lanes: 0 };
