import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DirectionalLight, MeshBasicMaterial, Object3D, PointLight, Vector3 } from 'three';
import { LIGHT } from '../../config';
import { disposeObject3D } from '../../sea/dispose';
import { debugStats, playerPos } from '../shared';
import { useSignTexture } from '../signTexture';
import { useWorldTheme } from '../useWorldTheme';
import type { Town } from './generate';
import { buildTownMeshes } from './instancing';
import type { Kit } from './kitLoader';
import { KIT } from './kitMeta';
import { KIT_SETS } from './kitSets';
import { MaterialBank } from './materials';
import { TownGround } from './TownGround';

/** Sun whose shadow box follows the player (about 45 m wide), so shadow texels stay dense. */
export function Sun() {
  const { theme } = useWorldTheme();
  const L = theme.light;
  const light = useRef<DirectionalLight>(null!);
  const target = useMemo(() => new Object3D(), []);
  const off = useMemo(() => new Vector3(...L.sunPos).setLength(32), [L.sunPos]);
  useEffect(() => { light.current.target = target; }, [target]);
  useFrame(() => {
    light.current.position.set(playerPos.x + off.x, off.y, playerPos.z + off.z);
    target.position.set(playerPos.x, 0, playerPos.z);
    target.updateMatrixWorld();
  });
  const h = LIGHT.shadowHalf;
  return (
    <>
      <primitive object={target} />
      <directionalLight
        ref={light} color={L.sun} intensity={L.sunIntensity} castShadow
        shadow-mapSize={[LIGHT.shadowMap, LIGHT.shadowMap]}
        shadow-camera-left={-h} shadow-camera-right={h} shadow-camera-top={h} shadow-camera-bottom={-h}
        shadow-camera-near={1} shadow-camera-far={80} shadow-bias={-0.0004}
      />
    </>
  );
}

/** At most LIGHT.lampLights real lights, handed to whichever lamp posts are nearest the player. */
function LampLights({ town }: { town: Town }) {
  const { theme } = useWorldTheme();
  const table = town.layout.kitSet ? KIT_SETS[town.layout.kitSet].table : KIT;
  const lamps = useMemo(
    () => town.placed.filter((p) => p.kit.startsWith('lamp_post')).map((p) => [p.x, p.y + table[p.kit].h * p.scale * 0.88, p.z] as const),
    [town],
  );
  const refs = useRef<(PointLight | null)[]>([]);
  const idx = useMemo(() => new Int32Array(LIGHT.lampLights), []);
  const dist = useMemo(() => new Float64Array(LIGHT.lampLights), []);
  useFrame(() => {
    idx.fill(-1); dist.fill(Infinity);
    for (let i = 0; i < lamps.length; i++) {
      const dx = lamps[i][0] - playerPos.x, dz = lamps[i][2] - playerPos.z, d = dx * dx + dz * dz;
      let slot = LIGHT.lampLights;
      while (slot > 0 && d < dist[slot - 1]) slot--;
      if (slot >= LIGHT.lampLights) continue;
      for (let s = LIGHT.lampLights - 1; s > slot; s--) { dist[s] = dist[s - 1]; idx[s] = idx[s - 1]; }
      dist[slot] = d; idx[slot] = i;
    }
    for (let s = 0; s < LIGHT.lampLights; s++) {
      const l = refs.current[s];
      if (!l) continue;
      const i = idx[s];
      l.visible = i >= 0;
      if (i >= 0) l.position.set(lamps[i][0], lamps[i][1], lamps[i][2]);
    }
  });
  return (
    <>
      {Array.from({ length: LIGHT.lampLights }, (_, i) => (
        <pointLight key={i} ref={(l) => { refs.current[i] = l; }} color={theme.light.lamp} intensity={theme.light.lampIntensity} distance={16} decay={2} />
      ))}
    </>
  );
}

/** Reads renderer numbers a few times a second for the debug overlay. */
export function StatsProbe({ colliders, lanes }: { colliders: number; lanes: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const acc = useRef({ t: 0, n: 0 });
  if (import.meta.env.DEV) { // test hooks: renderer.info and the scene graph
    (window as unknown as { __gl: unknown }).__gl = gl;
    (window as unknown as { __scene: unknown }).__scene = scene;
  }
  useFrame((_, dt) => {
    acc.current.t += dt; acc.current.n++;
    if (acc.current.t < 0.5) return;
    debugStats.fps = Math.round(acc.current.n / acc.current.t);
    debugStats.triangles = gl.info.render.triangles;
    debugStats.calls = gl.info.render.calls;
    debugStats.colliders = colliders; debugStats.lanes = lanes;
    acc.current.t = 0; acc.current.n = 0;
  });
  return null;
}

export function TownScene({ town, kit }: { town: Town; kit: Kit }) {
  const { theme, buildingName } = useWorldTheme();
  const bank = useMemo(() => new MaterialBank(), []);
  const built = useMemo(() => buildTownMeshes(town, kit, bank), [town, kit, bank]);
  const sign = useSignTexture(buildingName, theme.signColor);
  const signMat = useMemo(() => new MeshBasicMaterial({ map: sign }), [sign]);

  useLayoutEffect(() => { bank.applyTheme(theme); }, [bank, theme, built]);
  useLayoutEffect(() => { if (built.sign) built.sign.material = signMat; }, [built, signMat]);
  useEffect(() => () => signMat.dispose(), [signMat]);
  // Leaving the island frees the town's GPU memory. Deferred a tick so React StrictMode's test unmount does not free it early.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; setTimeout(() => { if (!live.current) { disposeObject3D(built.group); bank.dispose(); } }, 0); };
  }, [built, bank]);

  return (
    <>
      <primitive object={built.group} />
      <TownGround town={town} />
      <LampLights town={town} />
    </>
  );
}
