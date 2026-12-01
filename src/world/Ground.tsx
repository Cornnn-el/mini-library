import { useEffect, useMemo } from 'react';
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { useWorldTheme } from './useWorldTheme';

const CELLS = 16, CELL = 16; // stones per tile, px per stone

function makeCobbles() {
  const c = document.createElement('canvas');
  c.width = c.height = CELLS * CELL;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6e6670'; g.fillRect(0, 0, c.width, c.height);
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) {
    const v = (120 + Math.random() * 50) | 0;
    g.fillStyle = `rgb(${v},${v - 6},${v + 4})`;
    const px = x * CELL + (y % 2) * (CELL / 2) + 1;
    // draw twice so offset rows wrap seamlessly
    for (const ox of [0, -c.width]) {
      g.beginPath(); g.roundRect(px + ox, y * CELL + 1, CELL - 2, CELL - 2, 4); g.fill();
    }
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(14, 14);
  t.anisotropy = 8;
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function Ground() {
  const map = useMemo(makeCobbles, []);
  const { theme } = useWorldTheme();
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[80, 80]} />
      <meshStandardMaterial map={map} color={theme.groundTint} />
    </mesh>
  );
}
