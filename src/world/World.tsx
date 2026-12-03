import { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { CAMERA, FP_NEAR, KIT_SCALE, LIGHT } from '../config';
import { useApp } from '../store/app';
import { active, setActive, streetActive, townActive } from './active';
import { CameraRig } from './CameraRig';
import { DebugOverlay } from './DebugOverlay';
import { Ground } from './Ground';
import { bindWorldInput, clearKeys } from './input';
import { GERMAN_LAYOUT } from './layouts/german';
import { Player } from './Player';
import { Sky } from './Sky';
import { SpawnCircle } from './SpawnCircle';
import { Street } from './Street';
import { generateTown, type Town } from './town/generate';
import { loadKit, type Kit } from './town/kitLoader';
import { StatsProbe, Sun, TownScene } from './town/TownScene';
import { validateTown } from './town/validate';
import { useWorldTheme } from './useWorldTheme';

let townCache: Town | null = null;
function getTown(): Town {
  if (!townCache) {
    townCache = generateTown(GERMAN_LAYOUT, KIT_SCALE);
    if (import.meta.env.DEV) {
      const r = validateTown(townCache);
      if (r.errors.length) console.warn('[town] layout errors', r.errors);
      if (r.warnings.length) console.warn('[town] layout warnings', r.warnings);
    }
  }
  return townCache;
}

// Start downloading the kit as soon as this module loads.
void loadKit().catch(() => { });

type Phase = { kind: 'loading' } | { kind: 'town'; kit: Kit; town: Town } | { kind: 'street' };

export function World() {
  const mode = useApp((s) => s.mode);
  const { theme } = useWorldTheme();
  const L = theme.light;
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });

  useEffect(() => {
    let dead = false;
    loadKit()
      .then((kit) => {
        const town = getTown();
        setActive(townActive(town));
        if (!dead) setPhase({ kind: 'town', kit, town });
      })
      .catch((e) => {
        console.warn('[town] kit failed to load, using the plain street', e);
        setActive(streetActive());
        if (!dead) setPhase({ kind: 'street' });
      });
    return () => { dead = true; };
  }, []);

  useEffect(
    () => bindWorldInput(() => { if (useApp.getState().nearDoor) void useApp.getState().enterLibrary(); }, () => useApp.getState().toggleViewMode()),
    [],
  );
  useEffect(() => { if (mode !== 'world') clearKeys(); }, [mode]);

  if (phase.kind === 'loading') return <div className="town-loading" role="status">Building the old town…</div>;
  const street = phase.kind === 'street';

  return (
    <div className="stage" data-world={phase.kind}>
      <Canvas
        flat
        shadows="percentage"
        dpr={[1, 2]}
        frameloop={mode === 'library' ? 'never' : 'always'} // pause GPU work behind the library
        camera={{ fov: CAMERA.fov, near: FP_NEAR, far: 140, position: [active.spawn.x, 4, active.spawn.z + 7] }}
      >
        <Sky />
        <hemisphereLight color={L.hemiSky} groundColor={L.hemiGround} intensity={L.hemi} />
        {street ? (
          <>
            <directionalLight
              color={L.sun} intensity={L.sunIntensity} position={L.sunPos} castShadow
              shadow-mapSize={[LIGHT.shadowMap, LIGHT.shadowMap]}
              shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30}
              shadow-camera-near={1} shadow-camera-far={70} shadow-bias={-0.0004}
            />
            <Ground />
            <Street />
          </>
        ) : (
          <>
            <Sun />
            <TownScene town={(phase as { town: Town }).town} kit={(phase as { kit: Kit }).kit} />
            <StatsProbe colliders={active.world.count} lanes={(phase as { town: Town }).town.lanes.length} />
          </>
        )}
        <SpawnCircle />
        <Player />
        <CameraRig />
      </Canvas>
      <DebugOverlay />
    </div>
  );
}
