import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useAnimations, useGLTF } from '@react-three/drei';
import { Group, MathUtils, Mesh, Vector3, type AnimationAction, type Material } from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { boatPose } from '../sea/state';
import { ISLAND } from '../sea/layout';
import {
  ANIM_FADE, BOARD_RADIUS, CAMERA, CHAR_SCALE, ENTER_RADIUS, MODEL_URL, PLAYER_RADIUS, RUN_MULT, SMOOTH_ANGLE_DEG, SMOOTH_CHARACTER,
  SPEED, TURN_RATE, Y_SMOOTH_TIME,
} from '../config';
import { useApp } from '../store/app';
import { active } from './active';
import { bodyFacing, moveVector } from './firstPerson';
import { keys } from './input';
import { ModelBoundary } from './ModelBoundary';
import { fp, motion, playerPos, view } from './shared';
import { moveOnGround, speedFactor } from './terrain/walk';
import { smoothY, type YState } from './terrain/ysmooth';

const dir = new Vector3(); // reused every frame
const mvTmp = { x: 0, z: 0 };
const yState: YState = { y: 0, v: 0 };
/** Feet jump straight to the ground (spawn, teleport, respawn) so no smoothing slides through the map. */
const snapY = (p: Vector3) => { p.y = yState.y = active.terrain.groundHeight(p.x, p.z); yState.v = 0; };

/**
 * The model's combined "Idle"/"Walk" clips only move the root. The real motion lives in
 * per-node clips (Walk_Leg_L, Idle_Head, ...), so each state is a group of clips by prefix.
 */
function groupClips(names: string[]) {
  const by = (word: string) => names.filter((n) => n.toLowerCase().startsWith(word));
  return { idle: by('idle'), walk: by('walk') };
}

function Model() {
  const gltf = useGLTF(MODEL_URL);
  const root = useRef<Group>(null!);
  const { actions, names } = useAnimations(gltf.animations, root);
  const groups = useMemo(() => groupClips(names), [names]);
  const state = useRef<'idle' | 'walk' | null>(null);

  useEffect(() => {
    console.log('Animations found:', names);
    gltf.scene.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      // The GLB is cached by useGLTF, so smooth each geometry only once.
      if (SMOOTH_CHARACTER && !m.userData.smoothed) {
        m.geometry = toCreasedNormals(m.geometry, MathUtils.degToRad(SMOOTH_ANGLE_DEG));
        m.userData.smoothed = true;
      }
    });
  }, [names, gltf]);

  // First person: the body is not drawn (no color, no depth) but still casts its shadow.
  const hidden = useRef(false);
  const mats = useMemo(() => {
    const list: Material[] = [];
    gltf.scene.traverse((o) => {
      const m = (o as Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => list.push(x));
    });
    return list;
  }, [gltf]);

  useFrame(() => {
    const hide = fp.blend > 0.3;
    if (hide !== hidden.current) {
      hidden.current = hide;
      mats.forEach((m) => { m.colorWrite = !hide; m.depthWrite = !hide; });
    }
    const next = motion.moving ? 'walk' : 'idle';
    const speed = motion.running ? RUN_MULT : 1;
    if (next === 'walk') groups.walk.forEach((n) => { if (actions[n]) actions[n]!.timeScale = speed; });
    if (state.current === next) return;
    const play = (list: string[]) => list.forEach((n) => (actions[n] as AnimationAction | null)?.reset().fadeIn(ANIM_FADE).play());
    const stop = (list: string[]) => list.forEach((n) => (actions[n] as AnimationAction | null)?.fadeOut(ANIM_FADE));
    if (state.current) stop(state.current === 'walk' ? groups.walk : groups.idle);
    play(next === 'walk' ? groups.walk : groups.idle);
    state.current = next;
  });

  return (
    <group ref={root}>
      <primitive object={gltf.scene} scale={CHAR_SCALE} />
    </group>
  );
}

export function Player() {
  const group = useRef<Group>(null!);
  const facing = useRef(active.spawn.yaw);
  const nonce = useApp((s) => s.spawnNonce);
  useEffect(() => {
    group.current.position.y = 0; snapY(group.current.position); playerPos.copy(group.current.position); view.yaw = 0;
    if (import.meta.env.DEV) { // test hooks: jump somewhere without walking, inspect the body
      (window as unknown as { __player: Group }).__player = group.current;
      (window as unknown as { __teleport: (x: number, z: number) => void }).__teleport = (x, z) => { group.current.position.set(x, 0, z); snapY(group.current.position); playerPos.copy(group.current.position); };
    }
  }, []);

  useEffect(() => { group.current.rotation.order = 'YXZ'; }, []); // yaw first, so the boat can pitch and roll the character with it

  // Re-spawn: in front of the library door after leaving it, or on the pier after docking or fast travel.
  useEffect(() => {
    if (nonce === 0) return;
    const { spawnKind, scene } = useApp.getState();
    if (scene === 'sea') return; // the sea driver places the boat and the camera
    group.current.rotation.set(0, 0, 0);
    if (spawnKind === 'pier') {
      const b = ISLAND.boarding;
      group.current.position.set(b.x, 0, b.z); // the pier deck stays at y = 0
      yState.y = 0; yState.v = 0;
      facing.current = -Math.PI / 2; // face the town (west)
      group.current.rotation.y = facing.current;
      view.yaw = Math.PI / 2; view.pitch = CAMERA.pitch; view.dist = CAMERA.dist; fp.pitch = 0;
      playerPos.copy(group.current.position);
      return;
    }
    view.pitch = CAMERA.pitch; view.dist = CAMERA.dist;
    group.current.position.set(active.exit.x, 0, active.exit.z); snapY(group.current.position);
    facing.current = active.exit.yaw; // faces away from the door
    group.current.rotation.y = active.exit.yaw;
    // third person: camera looks back at the door from the lane; first person: look south, away from it
    view.yaw = useApp.getState().viewMode === 'first' ? active.exit.yaw + Math.PI : 0;
    fp.pitch = 0;
    playerPos.copy(group.current.position);
  }, [nonce]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05); // avoid a jump after the canvas was paused
    const app = useApp.getState();
    const world = app.mode === 'world';
    const p = group.current.position;
    if (app.scene === 'sea') { // standing in the boat
      p.set(boatPose.cx, boatPose.cy, boatPose.cz);
      group.current.rotation.set(boatPose.pitch * 0.6, boatPose.heading, boatPose.roll * 0.6);
      facing.current = boatPose.heading;
      motion.moving = false; motion.running = false;
      playerPos.copy(p);
      return;
    }

    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const { yaw } = view;
    const mv = moveVector(yaw, f, r, mvTmp);
    dir.set(mv.x, 0, mv.z);

    const moving = world && dir.lengthSq() > 0;
    const running = !!(keys.ShiftLeft || keys.ShiftRight);
    if (moving) {
      dir.normalize();
      const step = SPEED * (running ? RUN_MULT : 1) * dt * speedFactor(active.terrain, p.x, p.z, dir.x, dir.z);
      moveOnGround(active.world, active.terrain, p, dir.x * step, dir.z * step, PLAYER_RADIUS);
    }
    // Third person: the body turns toward where it walks. First person: it always faces the view (strafing does not turn it).
    const firstPerson = app.viewMode === 'first';
    if (firstPerson || moving) {
      const target = firstPerson ? bodyFacing(view.yaw) : Math.atan2(dir.x, dir.z); // model faces +Z
      let d = target - facing.current;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      facing.current += d * Math.min(1, dt * TURN_RATE * (firstPerson ? 2 : 1));
      group.current.rotation.y = facing.current;
    }
    const ab = active.bounds; // far safety clamp, never reached in the town
    p.x = Math.min(ab.maxX, Math.max(ab.minX, p.x));
    p.z = Math.min(ab.maxZ, Math.max(ab.minZ, p.z));
    if (!moving) active.world.resolve(p, PLAYER_RADIUS, undefined, active.terrain.groundHeight(p.x, p.z));
    if (!active.terrain.flat) p.y = smoothY(yState, active.terrain.groundHeight(p.x, p.z), Y_SMOOTH_TIME, dt);

    motion.moving = moving;
    motion.running = moving && running;
    playerPos.copy(p);

    const near = world && Math.hypot(p.x - active.door.x, p.z - active.door.z) < ENTER_RADIUS;
    if (near !== app.nearDoor) app.setNearDoor(near);
    const bd = ISLAND.boarding;
    const board = world && active.kind === 'town' && Math.hypot(p.x - bd.x, p.z - bd.z) < BOARD_RADIUS;
    if (board !== app.nearBoat) app.setNearBoat(board);
  });

  return (
    <group ref={group} position={[active.spawn.x, 0, active.spawn.z]} rotation-y={active.spawn.yaw}>
      <ModelBoundary>
        <Suspense fallback={null}>
          <Model />
        </Suspense>
      </ModelBoundary>
    </group>
  );
}
