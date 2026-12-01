import { useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { CAMERA, LIGHT } from '../config';
import { useApp } from '../store/app';
import { CameraRig } from './CameraRig';
import { Ground } from './Ground';
import { bindWorldInput, clearKeys } from './input';
import { Player } from './Player';
import { Sky } from './Sky';
import { SpawnCircle } from './SpawnCircle';
import { Street } from './Street';
import { useWorldTheme } from './useWorldTheme';

export function World() {
  const mode = useApp((s) => s.mode);
  const { theme } = useWorldTheme();
  const L = theme.light;

  useEffect(
    () => bindWorldInput(() => { if (useApp.getState().nearDoor) void useApp.getState().enterLibrary(); }),
    [],
  );
  useEffect(() => { if (mode !== 'world') clearKeys(); }, [mode]);

  return (
    <div className="stage">
      <Canvas
        flat
        shadows="percentage"
        dpr={[1, 2]}
        frameloop={mode === 'library' ? 'never' : 'always'} // pause GPU work behind the library
        camera={{ fov: CAMERA.fov, near: 0.1, far: 200, position: [0, 4, 19] }}
      >
        <Sky />
        <hemisphereLight color={L.hemiSky} groundColor={L.hemiGround} intensity={L.hemi} />
        <directionalLight
          color={L.sun}
          intensity={L.sunIntensity}
          position={L.sunPos}
          castShadow
          shadow-mapSize={[LIGHT.shadowMap, LIGHT.shadowMap]}
          shadow-camera-left={-30}
          shadow-camera-right={30}
          shadow-camera-top={30}
          shadow-camera-bottom={-30}
          shadow-camera-near={1}
          shadow-camera-far={70}
          shadow-bias={-0.0004}
        />
        <Ground />
        <Street />
        <SpawnCircle />
        <Player />
        <CameraRig />
      </Canvas>
    </div>
  );
}
