import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, DoubleSide, Group, MeshBasicMaterial, MeshLambertMaterial, RingGeometry, SpriteMaterial, type Sprite, type Texture } from 'three';
import { DOCK_ZONE_RADIUS, UNCHARTED } from '../config';
import { mulberry32 } from '../world/town/rng';
import { ISLAND, SHORE_RADIUS, islandYaw, slotCenter } from './layout';
import { BEACON_HEIGHT, buildProxy, paintHill } from './proxy';
import { nowSec, revealProgress, revealSeconds } from './reveal';

const pierRel = { x: ISLAND.pierTip.x - ISLAND.pivot.x, z: ISLAND.pierTip.z - ISLAND.pivot.z };
const dockRel = { x: ISLAND.dockZone.x - ISLAND.pivot.x, z: ISLAND.dockZone.z - ISLAND.pivot.z };

interface Props {
  slot: number;
  glow: Texture;
  /** When set, the fog is lifting (started at this time, in seconds) and the island is being charted. */
  liftT0?: number;
  onLifted?: () => void;
}

/**
 * The uncharted island: a low grey silhouette wrapped in fog clouds with a pale pulsing beacon over the pier and a
 * pale dock ring. No houses, no name. While `liftT0` runs it fades out under the island that is being revealed.
 */
export function FogIsland({ slot, glow, liftT0, onLifted }: Props) {
  const data = useMemo(() => buildProxy(slot * 131 + 7, SHORE_RADIUS, pierRel, UNCHARTED.peak), [slot]);
  useMemo(() => paintHill(data.hill, '#8796a3', '#9aa6b0'), [data]);
  const ring = useMemo(() => new RingGeometry(1, 1.12, 48), []);
  const mats = useMemo(() => ({
    hill: new MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true }),
    fog: new SpriteMaterial({ map: glow, color: 0xdde6ee, transparent: true, depthWrite: false, fog: false }),
    halo: new SpriteMaterial({ map: glow, color: UNCHARTED.beacon, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }),
    ring: new MeshBasicMaterial({ color: UNCHARTED.beacon, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
  }), [glow]);
  const puffs = useMemo(() => {
    const r = mulberry32(slot * 977 + 3);
    return Array.from({ length: UNCHARTED.fogPuffs }, (_, i) => {
      const a = (i / UNCHARTED.fogPuffs) * Math.PI * 2 + r() * 0.6, d = SHORE_RADIUS * (0.2 + r() * 0.6);
      return { x: Math.cos(a) * d, y: 3 + r() * 9, z: Math.sin(a) * d, s: 38 + r() * 34, ph: r() * 6.28 };
    });
  }, [slot]);
  const group = useRef<Group>(null!), sprites = useRef<(Sprite | null)[]>([]);
  const born = useRef(nowSec()), done = useRef(false);

  useEffect(() => () => { data.hill.dispose(); ring.dispose(); Object.values(mats).forEach((m) => m.dispose()); }, [data, ring, mats]);

  useFrame(({ clock }) => {
    const now = nowSec();
    const appear = liftT0 !== undefined ? 1 : revealProgress(now, born.current, UNCHARTED.appearSeconds);
    const level = appear * (liftT0 !== undefined ? 1 - revealProgress(now, liftT0, revealSeconds()) : 1);
    group.current.visible = level > 0.005;
    mats.hill.opacity = level; mats.fog.opacity = 0.5 * level;
    const t = clock.elapsedTime;
    mats.halo.opacity = level * (0.55 + 0.45 * Math.sin(t * 2.4 + slot));
    mats.ring.opacity = level * (0.3 + 0.25 * Math.sin(t * 1.8 + slot));
    puffs.forEach((p, i) => { const s = sprites.current[i]; if (s) { s.position.x = p.x + Math.sin(t * 0.08 + p.ph) * 4; s.position.y = p.y + Math.sin(t * 0.2 + p.ph) * 0.8; } });
    if (liftT0 !== undefined && !done.current && now - liftT0 >= revealSeconds()) { done.current = true; onLifted?.(); }
  });

  const c = slotCenter(slot), tip = { x: data.pier.x1 - 0.3, z: data.pier.z + 0.6 };
  return (
    <group ref={group} position={[c.x, 0, c.z]} rotation-y={islandYaw(slot)}>
      <mesh geometry={data.hill} material={mats.hill} />
      {puffs.map((p, i) => <sprite key={i} ref={(s) => { sprites.current[i] = s; }} material={mats.fog} position={[p.x, p.y, p.z]} scale={[p.s, p.s * 0.55, 1]} />)}
      <sprite material={mats.halo} position={[tip.x, BEACON_HEIGHT + 6, tip.z]} scale={[16, 16, 1]} />
      <mesh geometry={ring} material={mats.ring} position={[dockRel.x, 0.5, dockRel.z]} rotation-x={-Math.PI / 2} scale={DOCK_ZONE_RADIUS} />
    </group>
  );
}
