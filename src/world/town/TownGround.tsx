import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, ExtrudeGeometry, MeshStandardMaterial, NoColorSpace, Shape, Vector2 } from 'three';
import type { Town } from './generate';
import { COBBLE_TILE, GRASS_TILE, HERRING_TILE, makeCobbleTile, makeGrassTile, makeHerringboneTile } from './groundTextures';
import { maskBounds, rasterMask } from './groundMask';
import { useWorldTheme } from '../useWorldTheme';

/**
 * Generated ground: one big mesh whose albedo blends cobbles, herringbone and grass by a mask
 * canvas (rasterized lane polylines + plaza disc). No image files. The tiles repeat in world space,
 * so cobble detail stays at 128 px per meter at eye level.
 */
export function TownGround({ town }: { town: Town }) {
  const { theme } = useWorldTheme();
  const g = useMemo(() => {
    const m = rasterMask(town);
    const mask = new CanvasTexture(m.canvas);
    mask.colorSpace = NoColorSpace;
    mask.flipY = false; // rows run along +z in world space
    mask.anisotropy = 4;
    const cobble = makeCobbleTile(), herring = makeHerringboneTile(), grass = makeGrassTile();
    const uniforms = {
      uMask: { value: mask }, uCobble: { value: cobble }, uHerring: { value: herring }, uGrass: { value: grass },
      uMin: { value: new Vector2(m.minX, m.minZ) }, uSize: { value: m.size },
      uCobbleTint: { value: new Color('#ffffff') }, uGrassTint: { value: new Color('#9bb86e') },
    };
    const mat = new MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vWPos;
uniform sampler2D uMask, uCobble, uHerring, uGrass;
uniform vec2 uMin; uniform float uSize;
uniform vec3 uCobbleTint, uGrassTint;`)
        .replace('#include <map_fragment>', `
vec2 muv = (vWPos.xz - uMin) / uSize;
vec4 mk = texture2D(uMask, muv);
if (mk.b < 0.5) discard;
float nz = texture2D(uGrass, vWPos.xz * 0.21).g - 0.5;
vec3 gr = texture2D(uGrass, vWPos.xz / ${GRASS_TILE.toFixed(1)}).rgb * uGrassTint;
vec3 cb = texture2D(uCobble, vWPos.xz / ${COBBLE_TILE.toFixed(1)}).rgb * uCobbleTint;
vec2 hp = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vWPos.xz;
vec3 hb = texture2D(uHerring, hp / ${HERRING_TILE.toFixed(1)}).rgb * uCobbleTint;
float road = smoothstep(0.38, 0.62, mk.r + nz * 0.5);
float plaza = smoothstep(0.38, 0.62, mk.g + nz * 0.4);
vec3 albedo = mix(gr, cb, road);
albedo = mix(albedo, hb, plaza);
albedo *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.5, mk.r)) * smoothstep(0.02, 0.4, mk.r); // darker verge where grass meets cobbles
diffuseColor.rgb *= albedo;`);
    };
    mat.customProgramCacheKey = () => 'town-ground';
    const b = maskBounds(town);
    const shape = new Shape(town.island.map(([x, z]) => new Vector2(x, -z)));
    const cliff = new ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false });
    cliff.translate(0, 0, -2.04);
    cliff.rotateX(-Math.PI / 2);
    return { mat, uniforms, mask, cobble, herring, grass, b, cliff };
  }, [town]);

  useEffect(() => {
    g.uniforms.uCobbleTint.value.set(theme.cobble);
    g.uniforms.uGrassTint.value.set(theme.grass);
  }, [g, theme]);
  useEffect(() => () => { g.mat.dispose(); g.mask.dispose(); g.cobble.dispose(); g.herring.dispose(); g.grass.dispose(); g.cliff.dispose(); }, [g]);

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[g.b.minX + g.b.size / 2, 0, g.b.minZ + g.b.size / 2]} receiveShadow material={g.mat}>
        <planeGeometry args={[g.b.size, g.b.size]} />
      </mesh>
      <mesh geometry={g.cliff} receiveShadow>
        <meshStandardMaterial color="#6b5a4c" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, town.layout.waterY, 0]}>
        <planeGeometry args={[700, 700]} />
        <meshStandardMaterial color={theme.water} roughness={0.28} metalness={0.05} />
      </mesh>
    </>
  );
}
