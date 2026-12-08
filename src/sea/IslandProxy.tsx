import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending, CanvasTexture, Color, DoubleSide, MathUtils, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, SpriteMaterial, SRGBColorSpace,
  Vector3, type InstancedMesh, type Sprite, type Texture,
} from 'three';
import { DOCK_ZONE_RADIUS, SEA } from '../config';
import type { IslandRow } from '../db/db';
import { themeFor } from '../themes/themes';
import { ISLAND, SHORE_RADIUS, islandYaw, slotCenter } from './layout';
import { BEACON_HEIGHT, buildProxy, paintFor, partGeometries, proxyPalette } from './proxy';
import { nowSec, revealProgress, revealSeconds } from './reveal';
import { boat } from './state';

/** Soft radial glow used for lantern halos and the wake. */
export function radialTexture(): CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

function labelTexture(text: string): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.font = '700 64px Alegreya, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(30,24,20,0.75)'; g.lineJoin = 'round';
  g.strokeText(text, 256, 64, 480); g.fillStyle = '#fff6e4'; g.fillText(text, 256, 64, 480);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

const pierRel = { x: ISLAND.pierTip.x - ISLAND.pivot.x, z: ISLAND.pierTip.z - ISLAND.pivot.z };
const dockRel = { x: ISLAND.dockZone.x - ISLAND.pivot.x, z: ISLAND.dockZone.z - ISLAND.pivot.z };
const m4 = new Matrix4(), q = new Quaternion(), v3 = new Vector3(), s3 = new Vector3(), up = new Vector3(0, 1, 0), col = new Color();
const smooth = (a: number, b: number, x: number) => { const t = MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** One island seen from the sea: a hill, a few houses, a tower, a pier with a beacon, a dock ring and a name that fades in. */
export function IslandProxy({ island, slot, glow, dockWorld, revealT0 }: { island: IslandRow; slot: number; glow: Texture; dockWorld: { x: number; z: number }; /** Seconds, set while the island was just charted: it fades in from the fog. */ revealT0?: number }) {
  const theme = themeFor(island.themeId);
  const style = theme.proxyStyle, pal = useMemo(() => proxyPalette(style, theme), [style, theme]);
  const data = useMemo(() => buildProxy(island.seed, SHORE_RADIUS, pierRel, theme.proxyPeak, style), [island.seed, theme.proxyPeak, style]);
  const parts = useMemo(() => partGeometries(style), [style]);
  useMemo(() => paintFor(style, data.hill, theme.grass), [style, data, theme.grass]);
  const label = useMemo(() => labelTexture(island.name), [island.name]);
  const mats = useMemo(() => ({
    hill: new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    wall: new MeshLambertMaterial({ color: 0xffffff }),
    roof: new MeshLambertMaterial({ color: 0xffffff }),
    cap: new MeshLambertMaterial({ color: 0xffffff }),
    dot: new MeshBasicMaterial({ color: 0xc8402a }),
    tree: new MeshLambertMaterial({ color: 0x24402a }),
    stone: new MeshLambertMaterial({ color: 0xd9cfc0 }),
    wood: new MeshLambertMaterial({ color: 0x7a5a3c }),
    lantern: new MeshBasicMaterial({ color: 0xffd27a }),
    ring: new MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    disc: new MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.15, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
    halo: new SpriteMaterial({ map: glow, color: 0xffd27a, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }),
  }), [glow]);
  const walls = useRef<InstancedMesh>(null!), roofs = useRef<InstancedMesh>(null!), dots = useRef<InstancedMesh>(null), trees = useRef<InstancedMesh>(null), sprite = useRef<Sprite>(null!);
  const shown = useRef(-1);
  /** Solid parts fade with `rp`; the transparent flag is on only while it is below 1. */
  const applyReveal = (rp: number) => {
    if (rp === shown.current) return;
    shown.current = rp;
    for (const m of [mats.hill, mats.wall, mats.roof, mats.cap, mats.dot, mats.tree, mats.stone, mats.wood, mats.lantern]) { m.opacity = rp; m.transparent = rp < 1; }
  };
  useLayoutEffect(() => { applyReveal(revealT0 === undefined ? 1 : revealProgress(nowSec(), revealT0, revealSeconds())); });

  useLayoutEffect(() => {
    data.houses.forEach((h, i) => {
      q.setFromAxisAngle(up, h.rot); v3.set(h.x, h.y, h.z); s3.set(h.s, h.s, h.s);
      m4.compose(v3, q, s3);
      walls.current.setMatrixAt(i, m4); roofs.current.setMatrixAt(i, m4);
      walls.current.setColorAt(i, col.set(pal.walls[h.wall % pal.walls.length]));
      roofs.current.setColorAt(i, col.set(pal.roofs[h.roof % pal.roofs.length]));
    });
    walls.current.instanceMatrix.needsUpdate = roofs.current.instanceMatrix.needsUpdate = true;
    if (walls.current.instanceColor) walls.current.instanceColor.needsUpdate = roofs.current.instanceColor!.needsUpdate = true;
    data.lanterns.forEach((l, i) => { m4.makeTranslation(l.x, l.y, l.z); dots.current?.setMatrixAt(i, m4); });
    data.cypress.forEach((t, i) => { m4.compose(v3.set(t.x, t.y, t.z), q.identity(), s3.set(t.s, t.s, t.s)); trees.current?.setMatrixAt(i, m4); });
    if (dots.current) dots.current.instanceMatrix.needsUpdate = true;
    if (trees.current) trees.current.instanceMatrix.needsUpdate = true;
  }, [data, pal]);

  useEffect(() => { mats.cap.color.set(pal.cap); mats.dot.color.set(theme.accents.lantern ?? 0xc8402a); mats.lantern.color.set(theme.light.lamp); mats.ring.color.set(theme.light.lamp); mats.disc.color.set(theme.light.lamp); mats.halo.color.set(theme.light.lamp); }, [mats, theme, pal]);
  useEffect(() => () => {
    data.hill.dispose(); Object.values(parts).forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()); label.dispose();
  }, [data, parts, mats, label]);

  useFrame(({ clock }) => {
    const d = Math.hypot(boat.x - dockWorld.x, boat.z - dockWorld.z);
    const rp = revealT0 === undefined ? 1 : revealProgress(nowSec(), revealT0, revealSeconds());
    applyReveal(rp);
    const op = (1 - smooth(SEA.labelFade * 0.75, SEA.labelFade, d)) * rp;
    if (sprite.current) { sprite.current.material.opacity = op; sprite.current.visible = op > 0.01; }
    mats.ring.opacity = (0.55 + 0.35 * Math.sin(clock.elapsedTime * 2.2 + slot)) * rp;
    mats.halo.opacity = (0.7 + 0.3 * Math.sin(clock.elapsedTime * 3 + slot)) * rp;
  });

  const c = slotCenter(slot), len = data.pier.x1 - data.pier.x0;
  return (
    <group position={[c.x, 0, c.z]} rotation-y={islandYaw(slot)}>
      <mesh geometry={data.hill} material={mats.hill} />
      <instancedMesh ref={walls} args={[parts.body, mats.wall, data.houses.length]} />
      <instancedMesh ref={roofs} args={[parts.roof, mats.roof, data.houses.length]} />
      {data.lanterns.length > 0 && <instancedMesh ref={dots} args={[parts.dot, mats.dot, data.lanterns.length]} />}
      {data.cypress.length > 0 && <instancedMesh ref={trees} args={[parts.tree, mats.tree, data.cypress.length]} />}
      <mesh geometry={parts.tower} material={mats.stone} position={[data.tower.x, data.tower.y - 0.5, data.tower.z]} />
      <mesh geometry={parts.cap} material={mats.cap} position={[data.tower.x, data.tower.y - 0.5, data.tower.z]} />
      <mesh geometry={parts.deck} material={mats.wood} position={[data.pier.x0, 0, data.pier.z]} scale={[len, 1, 1]} />
      <mesh geometry={parts.pole} material={mats.wood} position={[data.pier.x1 - 0.3, 0, data.pier.z + 0.6]} />
      <mesh geometry={parts.lantern} material={mats.lantern} position={[data.pier.x1 - 0.3, BEACON_HEIGHT + 0.3, data.pier.z + 0.6]} />
      <sprite material={mats.halo} position={[data.pier.x1 - 0.3, BEACON_HEIGHT + 0.3, data.pier.z + 0.6]} scale={[7, 7, 1]} />
      <mesh geometry={parts.ring} material={mats.ring} position={[dockRel.x, 0.5, dockRel.z]} rotation-x={-Math.PI / 2} scale={DOCK_ZONE_RADIUS} />
      <mesh position={[dockRel.x, 0.49, dockRel.z]} rotation-x={-Math.PI / 2} material={mats.disc}><circleGeometry args={[DOCK_ZONE_RADIUS, 40]} /></mesh>
      <sprite ref={sprite} position={[data.pier.x1 - 0.3, BEACON_HEIGHT + 7, data.pier.z + 0.6]} scale={[24, 6, 1]}>
        <spriteMaterial map={label} transparent depthWrite={false} fog={false} opacity={0} />
      </sprite>
    </group>
  );
}
