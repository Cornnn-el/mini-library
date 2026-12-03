import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CAMERA, CAMERA_MIN_CLEAR } from '../config';
import { useApp } from '../store/app';
import { active } from './active';
import { solveCamera } from './town/camera';
import { camState, playerPos, view } from './shared';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Third-person follow camera: drag to orbit, wheel to zoom. */
export function CameraRig() {
  const gl = useThree((s) => s.gl);

  useEffect(() => {
    const el = gl.domElement;
    let drag = false;
    const down = (e: PointerEvent) => { drag = true; el.setPointerCapture(e.pointerId); };
    const up = (e: PointerEvent) => {
      drag = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag || useApp.getState().mode !== 'world') return;
      view.yaw -= e.movementX * CAMERA.orbitSpeed;
      view.pitch = clamp(view.pitch + e.movementY * CAMERA.pitchSpeed, CAMERA.minPitch, CAMERA.maxPitch);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      view.dist = clamp(view.dist + e.deltaY * CAMERA.zoomSpeed, CAMERA.minDist, CAMERA.maxDist);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointermove', move);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    // Wall check from the player toward the wanted orbit spot; closer when blocked, tilted up if needed.
    solveCamera(active.world, playerPos.x, 1, playerPos.z, view.yaw, view.pitch, view.dist, CAMERA_MIN_CLEAR, safe);
    // Coming closer is immediate (never inside a wall), going back out is eased.
    const out = 1 - Math.exp(-dt * 5);
    camState.dist = safe.dist < camState.dist ? safe.dist : camState.dist + (safe.dist - camState.dist) * out;
    camState.pitch += (safe.pitch - camState.pitch) * (1 - Math.exp(-dt * 8));
    if (camState.pitch < safe.pitch) camState.pitch = safe.pitch; // raised pitch also never lags behind a wall
    const { yaw } = view, { pitch, dist } = camState;
    camera.position.set(
      playerPos.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      1 + Math.sin(pitch) * dist,
      playerPos.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camState.x = camera.position.x; camState.y = camera.position.y; camState.z = camera.position.z;
    camera.lookAt(playerPos.x, CAMERA.lookHeight, playerPos.z);
  });
  return null;
}

const safe = { dist: CAMERA.dist, pitch: CAMERA.pitch };
