/** Banner covers never need more than this; larger pictures are scaled down before they are stored. */
export const COVER_MAX_W = 1400;
export const COVER_MAX_H = 700;

/** Pure size rule, so it can be tested without a canvas. Never enlarges. */
export function coverSize(w: number, h: number): { w: number; h: number } {
  const k = Math.min(1, COVER_MAX_W / w, COVER_MAX_H / h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** Downscale to a JPEG so the files table stays small (same idea as track covers). */
export async function normalizePageCover(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const { w, h } = coverSize(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); // transparent PNGs get a white backing
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode the picture.'))), 'image/jpeg', 0.85));
}
