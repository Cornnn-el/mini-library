import { useEffect } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useThree } from '@react-three/fiber';
import { SEA } from '../config';
import { useWorldTheme } from './useWorldTheme';

/** Sunset gradient background plus fog. */
export function Sky({ sea = false }: { sea?: boolean }) {
  const { theme } = useWorldTheme();
  const { sky, fog } = theme;
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (sea) return; // the sea paints its own sky dome (SeaLook)
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, sky[0]); gr.addColorStop(0.5, sky[1]); gr.addColorStop(1, sky[2]);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    scene.background = tex;
    return () => { scene.background = null; tex.dispose(); };
  }, [scene, sky, sea]);
  return <fog attach="fog" args={[fog.color, sea ? SEA.fogNear : fog.near, sea ? SEA.fogFar : fog.far]} />;
}
