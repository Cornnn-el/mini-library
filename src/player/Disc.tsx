import { useEffect, useRef } from 'react';
import type { Palette } from '../db/db';
import { drawVinyl } from './vinyl';
import { useSpin } from './useSpin';

interface Props { palette: Palette; seed: string; coverUrl: string | null; playing: boolean }

/** The rotating vinyl texture. Mounted only while the full player is visible. */
export function Disc({ palette, seed, coverUrl, playing }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useSpin(canvas, playing);

  useEffect(() => {
    const c = canvas.current!;
    let dead = false;
    drawVinyl(c, { palette, seed, label: null });
    if (!coverUrl) return;
    const img = new Image();
    img.onload = () => { if (!dead) drawVinyl(c, { palette, seed, label: img }); };
    img.src = coverUrl;
    return () => { dead = true; };
  }, [palette, seed, coverUrl]);

  return <canvas ref={canvas} className="vinyl-disc" width={512} height={512} aria-hidden="true" />;
}
