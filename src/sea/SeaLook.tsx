import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BackSide, Color, DirectionalLight, Fog, HemisphereLight, Mesh, ShaderMaterial, SphereGeometry } from 'three';
import { SEA_BLEND } from '../config';
import { useIslands } from '../islands/store';
import { themeFor } from '../themes/themes';
import { Look, blendLook, blendWeights, lookOf, neutralLook, seaLook } from './blend';
import { boat } from './state';

const vert = /* glsl */ `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(position, 1.0)); }`;
const frag = /* glsl */ `
  uniform vec3 uTop, uMid, uLow; varying vec3 vDir;
  void main() {
    float h = clamp(vDir.y, 0.0, 1.0);
    vec3 c = mix(uLow, uMid, smoothstep(0.0, 0.18, h));
    c = mix(c, uTop, smoothstep(0.18, 0.7, h));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

export interface BlendIsland { x: number; z: number; look: Look }
const dist = new Float64Array(16), w = [0, 0, 0], idx = [0, 0, 0];

/**
 * Sea sky, fog, hemisphere and sun light follow the boat: neutral open sea in the middle of the archipelago, the theme
 * of an island as the boat comes within SEA_BLEND.farM of its dock (full inside nearM), at most three islands at once.
 * Every frame is lerps into objects that already exist; nothing is allocated and no shader changes.
 */
export function SeaLook({ entries, sun }: { entries: BlendIsland[]; sun: React.RefObject<DirectionalLight | null> }) {
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const dome = useRef<Mesh>(null!);
  const geo = useMemo(() => new SphereGeometry(1500, 24, 12), []);
  const mat = useMemo(() => new ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, side: BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uTop: { value: new Color() }, uMid: { value: new Color() }, uLow: { value: new Color() } },
  }), []);
  const looks = useMemo(() => entries.map((e) => e.look), [entries]);
  const hemi = useRef<HemisphereLight | null>(null);
  useEffect(() => { hemi.current = scene.getObjectByProperty('isHemisphereLight', true) as HemisphereLight | null; }, [scene]);
  useEffect(() => () => {
    geo.dispose(); mat.dispose();
    // Back in a town the lights come from React props again; put the open island's colors back in case they did not change.
    const h = hemi.current, L = themeFor(useIslands.getState().islands.find((i) => i.id === useIslands.getState().activeId)?.themeId).light;
    if (h) { h.color.set(L.hemiSky); h.groundColor.set(L.hemiGround); h.intensity = L.hemi; }
  }, [geo, mat]);

  useFrame(() => {
    const n = Math.min(entries.length, dist.length);
    for (let i = 0; i < n; i++) dist[i] = Math.hypot(boat.x - entries[i].x, boat.z - entries[i].z);
    const k = blendWeights(dist, n, SEA_BLEND.farM, SEA_BLEND.nearM, SEA_BLEND.maxContributors, w, idx);
    const L = blendLook(seaLook, neutralLook(), looks, idx, w, k);
    const fog = scene.fog as Fog | null;
    if (fog) { fog.color.copy(L.fog); fog.near = L.fogNear; fog.far = L.fogFar; }
    const u = mat.uniforms;
    u.uTop.value.copy(L.sky[0]); u.uMid.value.copy(L.sky[1]); u.uLow.value.copy(L.sky[2]);
    dome.current.position.copy(camera.position);
    const h = hemi.current;
    if (h) { h.color.copy(L.hemiSky); h.groundColor.copy(L.hemiGround); h.intensity = L.hemi; }
    const s = sun.current;
    if (s) { s.color.copy(L.sun); s.intensity = L.sunI; s.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]); }
  });
  return <mesh ref={dome} geometry={geo} material={mat} frustumCulled={false} renderOrder={-10} />;
}

export const entriesFor = (islands: { themeId: string }[], docks: { x: number; z: number }[]): BlendIsland[] => islands.map((i, n) => ({ x: docks[n].x, z: docks[n].z, look: lookOf(themeFor(i.themeId)) }));
