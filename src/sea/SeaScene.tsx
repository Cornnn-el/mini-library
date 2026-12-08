import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DirectionalLight } from 'three';
import { useThree } from '@react-three/fiber';
import { SEA } from '../config';
import { useIslands } from '../islands/store';
import type { Kit } from '../world/town/kitLoader';
import { BoatModel } from './BoatModel';
import { FogIsland } from './FogIsland';
import { Birds, SplashFx, WakeFx, fxEnabled } from './SeaFx';
import { SeaLook, entriesFor } from './SeaLook';
import { neutralLook } from './blend';
import { IslandProxy, radialTexture } from './IslandProxy';
import { dockZoneWorld, shoreCircles, slotCenter } from './layout';
import { newlyVisible, nowSec, reveals, visibleIds } from './reveal';
import { validSlot } from './slots';
import { UNCHARTED_ID, unchartedSlot } from './uncharted';
import { DOCK_ZONE_RADIUS } from '../config';
import { seaData } from './state';
import { Water } from './Water';

/** Everything at sea: water, the islands that are not archived, the boat. A town is not loaded while this is. */
export function SeaScene({ kit }: { kit: Kit }) {
  const sun = useRef<DirectionalLight>(null);
  const N = neutralLook();
  const islands = useIslands((s) => s.islands);
  const camera = useThree((s) => s.camera);
  const visible = useMemo(() => islands.filter((i) => !i.archived && validSlot(i.slot)), [islands]);
  const entries = useMemo(() => entriesFor(visible, visible.map((i) => dockZoneWorld(i.slot!))), [visible]);
  const fx = fxEnabled();
  const glow = useMemo(() => radialTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);

  // The uncharted island floats in the first free slot (none when eight islands are open).
  const uncharted = useMemo(() => unchartedSlot(islands), [islands]);
  const centers = useMemo(() => [...visible.map((i) => slotCenter(i.slot!)), ...(uncharted !== null ? [slotCenter(uncharted)] : [])], [visible, uncharted]);

  // Islands that just appeared (charted here or created in the panel) fade in from the fog.
  const [lifts, setLifts] = useState<{ id: string; slot: number; t0: number }[]>([]);
  useEffect(() => {
    let prev = visibleIds(useIslands.getState().islands);
    const un = useIslands.subscribe((s) => {
      const fresh = newlyVisible(prev, s.islands);
      prev = visibleIds(s.islands);
      if (!fresh.length) return;
      const t0 = nowSec();
      fresh.forEach((id) => reveals.set(id, t0));
      setLifts((l) => [...l, ...fresh.map((id) => ({ id, slot: s.islands.find((i) => i.id === id)!.slot!, t0 }))]);
    });
    return () => { un(); reveals.clear(); };
  }, []);
  const lifted = useCallback((id: string) => setLifts((l) => l.filter((x) => x.id !== id)), []);

  // What the sim and the HUD look at: dock zones and shore circles of the islands on the ring, uncharted one included.
  useEffect(() => {
    seaData.docks = visible.map((i) => ({ id: i.id, name: i.name, slot: i.slot!, r: DOCK_ZONE_RADIUS, ...dockZoneWorld(i.slot!) }));
    seaData.shores = visible.flatMap((i) => shoreCircles(i.slot!));
    if (uncharted !== null) {
      seaData.docks.push({ id: UNCHARTED_ID, name: '?', slot: uncharted, r: DOCK_ZONE_RADIUS, ...dockZoneWorld(uncharted) });
      seaData.shores.push(...shoreCircles(uncharted));
    }
    return () => { seaData.docks = []; seaData.shores = []; };
  }, [visible, uncharted]);

  useEffect(() => { // open sea needs a far plane that reaches the horizon
    const old = camera.far;
    camera.far = SEA.cameraFar; camera.updateProjectionMatrix();
    return () => { camera.far = old; camera.updateProjectionMatrix(); };
  }, [camera]);

  return (
    <>
      <directionalLight ref={sun} color={N.sun} intensity={N.sunI} position={N.sunPos} />
      <SeaLook entries={entries} sun={sun} />
      <Water />
      {visible.map((i) => <IslandProxy key={i.id} island={i} slot={i.slot!} glow={glow} dockWorld={dockZoneWorld(i.slot!)} revealT0={reveals.get(i.id)} />)}
      {uncharted !== null && <FogIsland key={'idle' + uncharted} slot={uncharted} glow={glow} />}
      {lifts.map((l) => <FogIsland key={'lift' + l.id} slot={l.slot} glow={glow} liftT0={l.t0} onLifted={() => lifted(l.id)} />)}
      <BoatModel kit={kit} glow={glow} />
      {fx.wake && <WakeFx glow={glow} />}
      {fx.splash && <SplashFx glow={glow} />}
      {fx.birds && <Birds centers={centers} />}
    </>
  );
}
