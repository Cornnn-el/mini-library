import { useFrame } from '@react-three/fiber';
import { BOAT, SEA } from '../config';
import { useIslands } from '../islands/store';
import { useApp } from '../store/app';
import { keys } from '../world/input';
import { fp, view } from '../world/shared';
import { useChart } from './chartFlow';
import { applySoftBoundary, collideShores, nearestDockZone, stepBoat } from './boat';
import { boat, boatPose, CHAR_OFFSET_Z, placeBoatAtDock, seaClock, seaData, seaDev } from './state';
import { waveHeight, waveTilt } from './waves';
import { BOAT_SCALE } from '../config';

let initEpoch = -1;
const SUB = 1 / 30;

/**
 * Runs the boat every frame while the sea scene is loaded. It is mounted before Player and CameraRig,
 * so they always see this frame's boat.
 */
export function SeaDriver() {
  useFrame((_, delta) => {
    const app = useApp.getState();
    if (app.scene !== 'sea' || app.loaded !== `sea:${app.epoch}`) return;
    if (initEpoch !== app.epoch) { // first frame of this visit: put the boat in front of the island we left
      initEpoch = app.epoch;
      const { islands, activeId } = useIslands.getState();
      placeBoatAtDock(islands.find((i) => i.id === activeId)?.slot ?? 0);
      view.yaw = boat.heading + Math.PI; view.pitch = SEA.camPitch; view.dist = SEA.camDist; fp.pitch = 0;
      seaClock.t = 0;
    }
    const sailing = app.mode === 'sea';
    const paused = useChart.getState().phase !== 'closed'; // the chart form is open: hands off the helm
    const dt = Math.min(delta, 0.05) * seaDev.timeScale;
    const n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n;
    const input = {
      throttle: sailing && !paused ? (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) : 0,
      steer: sailing && !paused ? (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) : 0,
      boost: sailing && !paused && !!(keys.ShiftLeft || keys.ShiftRight),
    };
    for (let i = 0; i < n; i++) {
      stepBoat(boat, input, h);
      collideShores(boat, seaData.shores, BOAT.radius);
      applySoftBoundary(boat, h);
      seaClock.t += h;
    }
    const t = seaClock.t, tilt = waveTilt(boat.x, boat.z, boat.heading, t, 2.4 * BOAT_SCALE);
    boatPose.x = boat.x; boatPose.z = boat.z; boatPose.heading = boat.heading;
    boatPose.y = waveHeight(boat.x, boat.z, t);
    boatPose.pitch = tilt.pitch; boatPose.roll = tilt.roll + boat.roll;
    boatPose.cx = boat.x + Math.sin(boat.heading) * CHAR_OFFSET_Z;
    boatPose.cz = boat.z + Math.cos(boat.heading) * CHAR_OFFSET_Z;
    boatPose.cy = boatPose.y + SEA.deckY;

    if (!sailing || paused) return; // while the form is open the dock prompt stays as it was
    const zone = nearestDockZone(boat, seaData.docks);
    if ((zone?.id ?? null) !== (app.dock?.id ?? null)) app.setDock(zone ? { id: zone.id, name: zone.name } : null);
    const edge = Math.hypot(boat.x, boat.z) > SEA.softLimit - 30;
    if (edge !== app.seaHint) app.setSeaHint(edge);
  });
  return null;
}
