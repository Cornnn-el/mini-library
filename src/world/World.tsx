import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { CAMERA, FP_NEAR, KIT_SCALE, LIGHT } from '../config';
import { useApp } from '../store/app';
import { active, emptyActive, setActive, streetActive, townActive } from './active';
import { BoardingCircle } from './BoardingCircle';
import { SeaDriver } from '../sea/SeaDriver';
import { SeaScene } from '../sea/SeaScene';
import { CameraRig } from './CameraRig';
import { DebugOverlay } from './DebugOverlay';
import { Ground } from './Ground';
import { bindWorldInput, clearKeys } from './input';
import { LAYOUTS, type LayoutId } from './layouts';
import { HILLTEST_LAYOUT } from './layouts/hilltest';
import { Player } from './Player';
import { Sky } from './Sky';
import { SpawnCircle } from './SpawnCircle';
import { Street } from './Street';
import { generateTown, type Town } from './town/generate';
import { useChart } from '../sea/chartFlow';
import { UNCHARTED_ID } from '../sea/uncharted';
import { loadKit, type Kit } from './town/kitLoader';
import { kitLease } from './town/kitRelease';
import type { KitSetId } from './town/kitSets';
import { StatsProbe, Sun, TownScene } from './town/TownScene';
import { validateTown } from './town/validate';
import { useWorldTheme } from './useWorldTheme';

/** A fresh town every time one is loaded: nothing is cached, so leaving an island really frees it. */
function buildTown(id: LayoutId): Town {
  // Dev only: ?layout=hilltest loads the terrain test island instead of the theme's town.
  const hill = import.meta.env.DEV && new URLSearchParams(window.location.search).get('layout') === 'hilltest';
  const town = generateTown(hill ? HILLTEST_LAYOUT : LAYOUTS[id], KIT_SCALE);
  if (import.meta.env.DEV) {
    const r = validateTown(town);
    if (r.errors.length) console.warn('[town] layout errors', r.errors);
    if (r.warnings.length) console.warn('[town] layout warnings', r.warnings);
  }
  return town;
}

/** Lives inside the canvas: frees the kit once the scene that drew it is really gone (see kitRelease.ts). */
function KitScope({ kit, children }: { kit: Kit; children: ReactNode }) {
  const lease = useMemo(() => kitLease(kit), [kit]);
  useEffect(() => { lease.acquire(); return () => lease.release(); }, [lease]);
  return <>{children}</>;
}

/** `ep` is the epoch the scene was built for, so a leftover phase can never mark a newer scene as loaded. */
type Phase = { kind: 'loading' } | { kind: 'town'; kit: Kit; town: Town; ep: number } | { kind: 'street'; ep: number } | { kind: 'sea'; kit: Kit; ep: number };

export function World() {
  const mode = useApp((s) => s.mode);
  const scene = useApp((s) => s.scene);
  const epoch = useApp((s) => s.epoch);
  const { theme } = useWorldTheme();
  const L = theme.light;
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [booted, setBooted] = useState(false);

  // Load the scene for (scene, epoch); unload it when either changes. Only one town (or the sea) exists at a time.
  useEffect(() => {
    let dead = false;
    const layoutId = theme.layoutId;
    const hill = import.meta.env.DEV && new URLSearchParams(window.location.search).get('layout') === 'hilltest';
    const set: KitSetId = scene === 'sea' ? 'sea' : hill ? HILLTEST_LAYOUT.kitSet ?? 'asia' : theme.kitSet;
    loadKit(set)
      .then((kit) => {
        if (dead) { kit.dispose(); return; }
        if (scene === 'sea') { setActive(emptyActive()); setPhase({ kind: 'sea', kit, ep: epoch }); return; }
        const town = buildTown(layoutId);
        setActive(townActive(town));
        setPhase({ kind: 'town', kit, town, ep: epoch });
      })
      .catch((e) => {
        if (dead || scene === 'sea') return;
        console.warn('[town] kit failed to load, using the plain street', e);
        setActive(streetActive());
        setPhase({ kind: 'street', ep: epoch });
      });
    return () => { dead = true; setActive(emptyActive()); setPhase({ kind: 'loading' }); };
  }, [scene, epoch, theme.layoutId, theme.kitSet]);

  // Tell the fade the new scene is on screen (after React has mounted it).
  useEffect(() => {
    if (phase.kind === 'loading') return;
    setBooted(true);
    useApp.setState({ loaded: `${phase.kind === 'sea' ? 'sea' : 'town'}:${phase.ep}` });
  }, [phase]);

  useEffect(
    () => bindWorldInput(() => {
      const s = useApp.getState();
      if (s.mode === 'world' && s.nearDoor) void s.enterLibrary();
      else if (s.mode === 'world' && s.nearBoat) void s.setSail();
      else if (s.mode === 'sea' && s.dock) { if (s.dock.id === UNCHARTED_ID) useChart.getState().dispatch('open'); else void s.dockAt(s.dock.id); }
    }, () => useApp.getState().toggleViewMode()),
    [],
  );
  // No held key may survive a mode or scene change.
  useEffect(() => { clearKeys(); }, [mode, scene, epoch]);

  if (!booted) return <div className="town-loading" role="status">Building the old town…</div>;
  const street = phase.kind === 'street';
  const sea = scene === 'sea';

  return (
    <div className="stage" data-world={phase.kind === 'loading' ? 'loading' : phase.kind}>
      <Canvas
        flat
        shadows="percentage"
        dpr={[1, 2]}
        frameloop={mode === 'library' ? 'never' : 'always'} // pause GPU work behind the library
        camera={{ fov: CAMERA.fov, near: FP_NEAR, far: 140, position: [active.spawn.x, 4, active.spawn.z + 7] }}
      >
        <Sky sea={sea} />
        <hemisphereLight color={L.hemiSky} groundColor={L.hemiGround} intensity={L.hemi} />
        {street && (
          <>
            <directionalLight
              color={L.sun} intensity={L.sunIntensity} position={L.sunPos} castShadow
              shadow-mapSize={[LIGHT.shadowMap, LIGHT.shadowMap]}
              shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30}
              shadow-camera-near={1} shadow-camera-far={70} shadow-bias={-0.0004}
            />
            <Ground />
            <Street />
            <SpawnCircle />
          </>
        )}
        {phase.kind === 'town' && (
          <KitScope kit={phase.kit}>
            <Sun />
            <TownScene town={phase.town} kit={phase.kit} />
            <SpawnCircle />
            <BoardingCircle />
          </KitScope>
        )}
        {phase.kind === 'sea' && <KitScope kit={phase.kit}><SeaScene kit={phase.kit} /></KitScope>}
        <StatsProbe colliders={active.world.count} lanes={phase.kind === 'town' ? phase.town.lanes.length : 0} />
        <SeaDriver />
        <Player />
        <CameraRig />
      </Canvas>
      <DebugOverlay />
    </div>
  );
}
