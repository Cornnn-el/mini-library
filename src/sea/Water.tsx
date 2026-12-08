import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DoubleSide, ShaderMaterial, Vector3, type Mesh } from 'three';
import { SEA, SEA_FX, prefersReducedMotion } from '../config';
import { useRef } from 'react';
import { seaLook } from './blend';
import { seaClock } from './state';
import { WAVE_TERMS } from './waves';
import { waterGeometry } from './waterGeometry';

const WHITE = new Color(0xffffff);
const terms = WAVE_TERMS.map((w) => `vec4(${w.k.toFixed(5)}, ${w.dx.toFixed(4)}, ${w.dz.toFixed(4)}, ${w.speed.toFixed(3)})`).join(',');
const amps = WAVE_TERMS.map((w) => w.amp.toFixed(5)).join(',');

const vert = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  const vec4 T[3] = vec4[3](${terms});
  const float A[3] = float[3](${amps});
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    float h = 0.0; vec2 d = vec2(0.0);
    for (int i = 0; i < 3; i++) {
      float ph = T[i].x * (T[i].y * w.x + T[i].z * w.z) - T[i].w * uTime;
      h += A[i] * sin(ph);
      d += A[i] * T[i].x * cos(ph) * T[i].yz;
    }
    w.y += h;
    vWorld = w.xyz;
    vNormalW = normalize(vec3(-d.x, 1.0, -d.y));
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const frag = /* glsl */ `
  uniform vec3 uDeep, uShallow, uFog, uSun, uCam;
  uniform float uNear, uFar, uTime, uGlint;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vec3 V = uCam - vWorld; float dist = length(V); V /= dist;
    vec3 N = normalize(vNormalW);
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 col = mix(uDeep, uShallow, 0.12 + 0.6 * fres);
    // moving glints: the sun reflected off small wave facets
    vec3 L = normalize(uSun);
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 90.0);
    float sparkle = 0.5 + 0.5 * sin(vWorld.x * 1.7 + uTime * 1.3) * sin(vWorld.z * 1.9 - uTime * 1.1);
    col += vec3(1.0, 0.95, 0.85) * spec * (0.5 + sparkle) * 0.9;
    // sun glitter: a broad lobe around the mirror direction, so the glitter path swings with the camera, twinkling in small cells
    float broad = pow(max(dot(reflect(-L, N), V), 0.0), 14.0);
    vec2 p = vWorld.xz * 0.8 + vec2(uTime * 0.3, -uTime * 0.18);
    vec2 cell = floor(p);
    vec2 rnd = fract(sin(vec2(dot(cell, vec2(12.9898, 78.233)), dot(cell, vec2(39.346, 11.135)))) * 43758.5453);
    float dotd = length(fract(p) - (0.25 + 0.5 * rnd)); // a small round spark somewhere inside each cell
    float tw = smoothstep(0.16, 0.0, dotd) * step(0.55, rnd.x) * (0.65 + 0.35 * sin(uTime * 3.0 + rnd.y * 40.0));
    col += vec3(1.0, 0.96, 0.85) * broad * tw * 0.8 * uGlint;
    // far water goes pale like the sky, then into the fog
    col = mix(col, uFog, smoothstep(40.0, 700.0, dist) * 0.45);
    float f = smoothstep(uNear, uFar, dist);
    gl_FragColor = vec4(mix(col, uFog, f), 1.0);
    #include <colorspace_fragment>
  }`;

/** The sea: one disc that follows the camera, waves in the vertex shader, no reflections. */
export function Water() {
  const mesh = useRef<Mesh>(null!);
  const geo = useMemo(() => waterGeometry(), []);
  const mat = useMemo(() => new ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, side: DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uDeep: { value: new Color() }, uShallow: { value: new Color() }, uFog: { value: new Color() },
      uSun: { value: new Vector3() }, uCam: { value: new Vector3() }, uNear: { value: SEA.fogNear }, uFar: { value: SEA.fogFar }, uGlint: { value: SEA_FX.glints && !prefersReducedMotion() ? 1 : 0 },
    },
  }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(({ camera }) => {
    mesh.current.position.set(camera.position.x, 0, camera.position.z);
    mat.uniforms.uTime.value = seaClock.t;
    const u = mat.uniforms, L = seaLook;
    u.uCam.value.copy(camera.position);
    u.uDeep.value.copy(L.water).multiplyScalar(0.8);
    u.uShallow.value.copy(L.water).lerp(WHITE, 0.28);
    u.uFog.value.copy(L.fog);
    u.uSun.value.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
    u.uNear.value = L.fogNear; u.uFar.value = L.fogFar;
  });
  return <mesh ref={mesh} geometry={geo} material={mat} frustumCulled={false} renderOrder={-1} />;
}
