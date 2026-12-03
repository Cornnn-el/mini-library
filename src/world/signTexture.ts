import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';

/** The building name painted on a canvas so no font download is needed at runtime. */
export function useSignTexture(text: string, color: string) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 112;
    const t = new CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => {
    const draw = () => {
      const c = tex.image as HTMLCanvasElement;
      const g = c.getContext('2d')!;
      g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
      g.strokeStyle = 'rgba(251,244,228,0.55)'; g.lineWidth = 4; g.strokeRect(8, 8, c.width - 16, c.height - 16);
      g.fillStyle = '#fbf4e4'; g.font = `700 ${text.length > 12 ? 48 : 64}px Alegreya, Georgia, serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, c.width / 2, c.height / 2 + 4);
      tex.needsUpdate = true;
    };
    draw();
    document.fonts?.load('700 58px Alegreya').then(draw).catch(() => { });
    return () => tex.dispose();
  }, [tex, text, color]);
  return tex;
}
