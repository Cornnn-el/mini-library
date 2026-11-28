import { Vector3 } from 'three';
import { CAMERA, PLAYER_START } from '../config';

// Mutable state shared between useFrame loops (no React re-renders).
export const view = { yaw: 0, pitch: CAMERA.pitch, dist: CAMERA.dist };
export const playerPos = new Vector3(...PLAYER_START);
export const motion = { moving: false, running: false };
