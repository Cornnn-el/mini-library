import { useEffect, useMemo } from 'react';
import { BufferGeometry, CanvasTexture, Color, ExtrudeGeometry, Float32BufferAttribute, MeshStandardMaterial, NoColorSpace, Shape, Uint32BufferAttribute, Vector2 } from 'three';
import { buildChunk, planChunks } from '../terrain/meshplan';
import { ROAD_WEIGHT_GLSL } from '../terrain/roadslope';
import type { Town } from './generate';
import { COBBLE_TILE, GRASS_TILE, HERRING_TILE, makeCobbleTile, makeFlagTile, makeGrassTile, makeHerringboneTile } from './groundTextures';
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
    const cobble = makeCobbleTile(), flag = makeFlagTile(), herring = makeHerringboneTile(), grass = makeGrassTile();
    const uniforms = {
      uMask: { value: mask }, uCobble: { value: cobble }, uHerring: { value: herring }, uGrass: { value: grass },
      uMin: { value: new Vector2(m.minX, m.minZ) }, uSize: { value: m.size },
      uCobbleTint: { value: new Color('#ffffff') }, uPlazaTint: { value: new Color('#ffffff') }, uRock: { value: new Color('#9f8a6f') }, uGrassTint: { value: new Color('#9bb86e') },
    };
    const terrain = !town.terrain.flat;
    const mat = new MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vWPos;
varying vec3 vWN;
uniform sampler2D uMask, uCobble, uHerring, uGrass;
uniform vec2 uMin; uniform float uSize;
uniform vec3 uCobbleTint, uPlazaTint, uGrassTint, uRock;`)
        .replace('#include <map_fragment>', `
vec2 muv = (vWPos.xz - uMin) / uSize;
vec4 mk = texture2D(uMask, muv);
if (mk.b < 0.5) discard;
float nz = texture2D(uGrass, vWPos.xz * 0.21).g - 0.5;
vec3 gr = texture2D(uGrass, vWPos.xz / ${GRASS_TILE.toFixed(1)}).rgb * uGrassTint;
vec3 cb = texture2D(uCobble, vWPos.xz / ${COBBLE_TILE.toFixed(1)}).rgb * uCobbleTint;
vec2 hp = mat2(0.7071, -0.7071, 0.7071, 0.7071) * vWPos.xz;
vec3 hb = texture2D(uHerring, hp / ${HERRING_TILE.toFixed(1)}).rgb * uPlazaTint;
float road = smoothstep(0.38, 0.62, mk.r + nz * 0.5);
float plaza = smoothstep(0.38, 0.62, mk.g + nz * 0.4);
${terrain ? `float ny = normalize(vWN).y; float roadW = ${ROAD_WEIGHT_GLSL}; road *= roadW; plaza *= roadW;` : ''}
vec3 albedo = mix(gr, cb, road);
albedo = mix(albedo, hb, plaza);
albedo *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.5, mk.r)) * smoothstep(0.02, 0.4, mk.r); // darker verge where grass meets cobbles
${terrain ? `
// steep ground turns to rock; sampled on the two vertical planes so a cliff face is never a stretched top texture
vec3 an = abs(normalize(vWN));
vec3 rk = (texture2D(uGrass, vWPos.zy / ${GRASS_TILE.toFixed(1)}).rgb * an.x + texture2D(uGrass, vWPos.xy / ${GRASS_TILE.toFixed(1)}).rgb * an.z) / max(an.x + an.z, 0.001);
rk = vec3(dot(rk, vec3(0.33))) * uRock;
float steep = 1.0 - smoothstep(0.66, 0.92, normalize(vWN).y);
albedo = mix(albedo, rk, steep);` : ''}
diffuseColor.rgb *= albedo;`);
    };
    mat.customProgramCacheKey = () => (terrain ? 'town-ground-terrain' : 'town-ground');
    const b = maskBounds(town);
    const shape = new Shape(town.island.map(([x, z]) => new Vector2(x, -z)));
    const cliff = new ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false });
    cliff.translate(0, 0, -2.04);
    cliff.rotateX(-Math.PI / 2);
    const chunks = terrain ? planChunks(town.terrain).map((c) => {
      const d = buildChunk(town.terrain, c), geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(d.positions, 3));
      geo.setAttribute('normal', new Float32BufferAttribute(d.normals, 3));
      geo.setIndex(new Uint32BufferAttribute(d.indices, 1));
      geo.computeBoundingSphere();
      return { key: `${c.x0},${c.z0}`, geo };
    }) : [];
    return { mat, uniforms, mask, cobble, flag, herring, grass, b, cliff, chunks, terrain };
  }, [town]);

  useEffect(() => {
    g.uniforms.uCobbleTint.value.set(theme.cobble);
    g.uniforms.uPlazaTint.value.set(theme.ground.plaza ?? theme.cobble);
    g.uniforms.uCobble.value = theme.ground.road === 'flag' ? g.flag : g.cobble;
    // rock: the theme's cliff color, scaled because the grass tile averages dark
    g.uniforms.uRock.value.set(theme.ground.rock).multiplyScalar(3.3);
    g.uniforms.uGrassTint.value.set(theme.grass);
  }, [g, theme]);
  useEffect(() => () => { g.mat.dispose(); g.mask.dispose(); g.cobble.dispose(); g.flag.dispose(); g.herring.dispose(); g.grass.dispose(); g.cliff.dispose(); g.chunks.forEach((c) => c.geo.dispose()); }, [g]);

  return (
    <>
      {g.terrain ? g.chunks.map((c) => <mesh key={c.key} geometry={c.geo} material={g.mat} receiveShadow />) : (
        <>
          <mesh rotation-x={-Math.PI / 2} position={[g.b.minX + g.b.size / 2, 0, g.b.minZ + g.b.size / 2]} receiveShadow material={g.mat}>
            <planeGeometry args={[g.b.size, g.b.size]} />
          </mesh>
          <mesh geometry={g.cliff} receiveShadow>
            <meshStandardMaterial color="#6b5a4c" roughness={1} />
          </mesh>
        </>
      )}
      <mesh rotation-x={-Math.PI / 2} position={[0, town.layout.waterY, 0]}>
        <planeGeometry args={[700, 700]} />
        <meshStandardMaterial color={theme.water} roughness={0.28} metalness={0.05} />
      </mesh>
    </>
  );
}
