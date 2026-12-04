import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { SEA } from '../config';
import { useIslands } from '../islands/store';
import { useWorldTheme } from '../world/useWorldTheme';
import type { Kit } from '../world/town/kitLoader';
import { BoatModel } from './BoatModel';
import { IslandProxy, radialTexture } from './IslandProxy';
import { dockZoneWorld, shoreCircles } from './layout';
import { validSlot } from './slots';
import { DOCK_ZONE_RADIUS } from '../config';
import { seaData } from './state';
import { Water } from './Water';

/** Everything at sea: water, the islands that are not archived, the boat. A town is not loaded while this is. */
export function SeaScene({ kit }: { kit: Kit }) {
  const { theme } = useWorldTheme();
  const L = theme.light;
  const islands = useIslands((s) => s.islands);
  const camera = useThree((s) => s.camera);
  const visible = useMemo(() => islands.filter((i) => !i.archived && validSlot(i.slot)), [islands]);
  const glow = useMemo(() => radialTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);

  // What the sim and the HUD look at: dock zones and shore circles of the islands on the ring.
  useEffect(() => {
    seaData.docks = visible.map((i) => ({ id: i.id, name: i.name, slot: i.slot!, r: DOCK_ZONE_RADIUS, ...dockZoneWorld(i.slot!) }));
    seaData.shores = visible.flatMap((i) => shoreCircles(i.slot!));
    return () => { seaData.docks = []; seaData.shores = []; };
  }, [visible]);

  useEffect(() => { // open sea needs a far plane that reaches the horizon
    const old = camera.far;
    camera.far = SEA.cameraFar; camera.updateProjectionMatrix();
    return () => { camera.far = old; camera.updateProjectionMatrix(); };
  }, [camera]);

  return (
    <>
      <directionalLight color={L.sun} intensity={L.sunIntensity} position={L.sunPos} />
      <Water water={theme.water} fog={theme.fog.color} sun={L.sunPos} />
      {visible.map((i) => <IslandProxy key={i.id} island={i} slot={i.slot!} glow={glow} dockWorld={dockZoneWorld(i.slot!)} />)}
      <BoatModel kit={kit} glow={glow} />
    </>
  );
}
