import { useMemo } from 'react';
import { House } from './House';
import { LIBRARY, themedHouses } from './layout';
import type { Theme } from '../themes/themes';
import { useSignTexture } from './signTexture';
import { useWorldTheme } from './useWorldTheme';

function LibraryHouse({ theme, name }: { theme: Theme; name: string }) {
  const sign = useSignTexture(name, theme.signColor);
  const front = LIBRARY.d / 2;
  return (
    <House {...LIBRARY} wall={theme.libraryWall} roof={theme.libraryRoof}>
      <mesh position={[0, 1.4, front + 0.1]}>
        <boxGeometry args={[1.8, 2.8, 0.2]} />
        <meshStandardMaterial color={0x3b2a20} roughness={0.9} />
      </mesh>
      <mesh position={[0, 3.6, front + 0.1]}>
        <boxGeometry args={[3.2, 0.7, 0.2]} />
        <meshStandardMaterial color={theme.signColor} roughness={0.9} />
      </mesh>
      <mesh position={[0, 3.6, front + 0.215]}>
        <planeGeometry args={[3.0, 0.56]} />
        <meshBasicMaterial map={sign} />
      </mesh>
      <pointLight position={[0, 3, front + 2]} color={theme.light.lamp} intensity={theme.light.lampIntensity} distance={12} />
    </House>
  );
}

export function Street() {
  const { theme, buildingName } = useWorldTheme();
  const houses = useMemo(() => themedHouses(theme), [theme]);
  return (
    <>
      {houses.map((h, i) => <House key={i} {...h} />)}
      <LibraryHouse theme={theme} name={buildingName} />
    </>
  );
}
