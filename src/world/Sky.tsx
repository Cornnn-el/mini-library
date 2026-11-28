import { useEffect } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useThree } from '@react-three/fiber';
import { FOG, SKY } from '../config';

/** Sunset gradient background plus fog. */
export function Sky() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const g = c.getContext('2d')!;
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, SKY[0]); gr.addColorStop(0.5, SKY[1]); gr.addColorStop(1, SKY[2]);
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    scene.background = tex;
    return () => { scene.background = null; tex.dispose(); };
  }, [scene]);
  return <fog attach="fog" args={[FOG.color, FOG.near, FOG.far]} />;
}
