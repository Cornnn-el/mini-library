import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { House } from './House';
import { LIBRARY, themedHouses } from './layout';
import type { Theme } from '../themes/themes';
import { useWorldTheme } from './useWorldTheme';

/** The building name painted on a canvas so no font download is needed at runtime. */
function useSignTexture(text: string, color: string) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => {
    const draw = () => {
      const c = tex.image as HTMLCanvasElement;
      const g = c.getContext('2d')!;
      g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#fbf4e4'; g.font = `700 ${text.length > 12 ? 44 : 58}px Alegreya, Georgia, serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, c.width / 2, c.height / 2 + 3);
      tex.needsUpdate = true;
    };
    draw();
    document.fonts?.load('700 58px Alegreya').then(draw).catch(() => { });
    return () => tex.dispose();
  }, [tex, text, color]);
  return tex;
}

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
