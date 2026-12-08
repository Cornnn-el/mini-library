import { BOAT_SCALE, DOCK_ZONE_RADIUS, SEA } from '../config';
import { newBoat, type Circle, type DockZone } from './boat';
import { departurePose } from './layout';

/** Live sea state, shared between the sim, the 3D scene, the camera and the HUD (like world/shared.ts for towns). */
export const boat = newBoat();
export const boatPose = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, /** where the character stands */ cx: 0, cy: 0, cz: 0 };
export const seaData: { docks: (DockZone & { slot: number })[]; shores: Circle[] } = { docks: [], shores: [] };
export const seaClock = { t: 0 };
export const seaDev = { timeScale: 1, /** tests: keep the birds on even when the frame time is high */ birdsAlways: false };
export const seaCam = { lastDragAt: 0 };
/** Local offset (in the boat's frame) where the character stands, slightly aft of the middle. */
export const CHAR_OFFSET_Z = -0.25 * BOAT_SCALE;
export const MODEL_YAW = 0; // kit rowboat bow is +z

export function placeBoatAtDock(slot: number) {
  const p = departurePose(slot, DOCK_ZONE_RADIUS, SEA.departGap);
  Object.assign(boat, { x: p.x, z: p.z, heading: p.heading, vx: 0, vz: 0, yawRate: 0, roll: 0 });
}
