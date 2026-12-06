import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { CAMERA, CAMERA_GROUND_CLEAR, CAMERA_MIN_CLEAR, FP_FOV, MAX_CAMERA_RISE, SEA, prefersReducedMotion } from '../config';
import { boat, seaCam } from '../sea/state';
import { useApp } from '../store/app';
import { active } from './active';
import { applyLookDrag, easeBlend, eyePosition, lookDirection, stepBlend } from './firstPerson';
import { camState, fp, playerPos, view } from './shared';
import { clampCanopyHeight, safeCameraDist, solveCamera, stepCamera } from './town/camera';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Camera rig: third-person orbit (drag, wheel) or first person (drag to look), eased between the two. */
export function CameraRig() {
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const el = gl.domElement;
    let drag = false;
    const first = () => useApp.getState().viewMode === 'first';
    const down = (e: PointerEvent) => {
      drag = true; el.setPointerCapture(e.pointerId);
      if (first()) el.style.cursor = 'grabbing';
    };
    const up = (e: PointerEvent) => {
      drag = false; el.style.cursor = first() ? 'grab' : '';
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const m = useApp.getState().mode;
      if (!drag || (m !== 'world' && m !== 'sea')) return;
      seaCam.lastDragAt = performance.now();
      if (first()) { // look: same speeds as the orbit, no pointer lock
        const s = { yaw: view.yaw, pitch: fp.pitch };
        applyLookDrag(s, e.movementX, e.movementY, CAMERA.orbitSpeed, CAMERA.pitchSpeed);
        view.yaw = s.yaw; fp.pitch = s.pitch;
        return;
      }
      view.yaw -= e.movementX * CAMERA.orbitSpeed;
      view.pitch = clamp(view.pitch + e.movementY * CAMERA.pitchSpeed, CAMERA.minPitch, CAMERA.maxPitch);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (first()) return; // zoom is third person only
      const sea = useApp.getState().scene === 'sea';
      view.dist = clamp(view.dist + e.deltaY * CAMERA.zoomSpeed * (sea ? 2 : 1), sea ? SEA.camMinDist : CAMERA.minDist, sea ? SEA.camMaxDist : CAMERA.maxDist);
    };
    if (import.meta.env.DEV) (window as unknown as { __canvas: HTMLElement }).__canvas = el;
    el.style.cursor = first() ? 'grab' : '';
    const unsub = useApp.subscribe((s, p) => { if (s.viewMode !== p.viewMode && !drag) el.style.cursor = s.viewMode === 'first' ? 'grab' : ''; });
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointermove', move);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      unsub();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const cam = camera as PerspectiveCamera;
    if (import.meta.env.DEV) (window as unknown as { __cam: PerspectiveCamera }).__cam = cam;
    const sea = useApp.getState().scene === 'sea';
    const want = useApp.getState().viewMode === 'first' ? 1 : 0;
    if (want === 1 && fp.blend === 0) fp.pitch = 0; // start level when entering first person
    fp.blend = stepBlend(fp.blend, want, dt, prefersReducedMotion());
    const s = easeBlend(fp.blend);

    // Third-person orbit: closer when a wall is in the way, then a limited tilt, every change smoothed.
    if (fp.blend < 1 && sea) { // open water: no walls, just a chase camera that swings back behind the boat when left alone
      if (want === 0 && performance.now() - seaCam.lastDragAt > SEA.recenterDelay * 1000) {
        const d = Math.atan2(Math.sin(boat.heading + Math.PI - view.yaw), Math.cos(boat.heading + Math.PI - view.yaw));
        view.yaw += d * (1 - Math.exp(-SEA.recenterRate * dt));
      }
      camState.dist = view.dist; camState.pitch = view.pitch;
    } else if (fp.blend < 1) {
      const py = playerPos.y + 1;
      solveCamera(active.world, playerPos.x, py, playerPos.z, view.yaw, view.pitch, view.dist, CAMERA_MIN_CLEAR, goal, active.terrain);
      stepCamera(camState, goal, dt);
      // Last line of defence: the smoothed pose must still be clear of every wall.
      const clear = safeCameraDist(active.world, playerPos.x, py, playerPos.z, view.yaw, camState.pitch, camState.dist, active.terrain);
      if (clear < camState.dist) camState.dist = clear;
    }
    const { yaw } = view, { pitch, dist } = camState;
    const tx = playerPos.x + Math.sin(yaw) * Math.cos(pitch) * dist;
    const base = playerPos.y; // 0 in towns, the deck height in the boat
    let ty = Math.max(sea ? 0.8 : -1e9, base + 1 + Math.sin(pitch) * dist);
    const tz = playerPos.z + Math.cos(yaw) * Math.cos(pitch) * dist;
    if (!sea && !active.terrain.flat) {
      const floor = active.terrain.groundHeight(tx, tz) + CAMERA_GROUND_CLEAR;
      ty = active.town?.layout.canopy ? clampCanopyHeight(ty, base, floor, MAX_CAMERA_RISE) : Math.max(ty, floor);
    }
    const eye = eyePosition(playerPos.x, playerPos.z, yaw, eyeV);
    eye.y += base;
    const look = lookDirection(yaw, fp.pitch, lookV);

    if (s <= 0) {
      camera.position.set(tx, ty, tz);
      camera.lookAt(playerPos.x, base + CAMERA.lookHeight, playerPos.z);
    } else if (s >= 1) {
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(eye.x + look.x, eye.y + look.y, eye.z + look.z);
    } else { // the orbit collapses into the head while the view turns to look ahead
      camera.position.set(tx + (eye.x - tx) * s, ty + (eye.y - ty) * s, tz + (eye.z - tz) * s);
      const fx = eye.x + look.x * 4, fy = eye.y + look.y * 4, fz = eye.z + look.z * 4;
      camera.lookAt(playerPos.x + (fx - playerPos.x) * s, base + CAMERA.lookHeight + (fy - base - CAMERA.lookHeight) * s, playerPos.z + (fz - playerPos.z) * s);
    }
    const fov = CAMERA.fov + (FP_FOV - CAMERA.fov) * s;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    camState.x = camera.position.x; camState.y = camera.position.y; camState.z = camera.position.z;
  });
  return null;
}

const goal = { dist: CAMERA.dist, pitch: CAMERA.pitch };
const eyeV = { x: 0, y: 0, z: 0 };
const lookV = { x: 0, y: 0, z: 0 };
