export interface Tags { title: string; artist: string; cover: Blob | null }

/** Read title, artist and embedded cover. music-metadata is loaded on demand (big chunk). */
export async function readTags(file: File): Promise<Tags> {
  const title = file.name.replace(/\.[^.]+$/, '');
  try {
    const { parseBlob, selectCover } = await import('music-metadata');
    const meta = await parseBlob(file, { skipPostHeaders: true });
    const pic = selectCover(meta.common.picture);
    return {
      title: meta.common.title?.trim() || title,
      artist: (meta.common.artist ?? meta.common.albumArtist)?.trim() || 'Unknown artist',
      cover: pic ? new Blob([pic.data as BlobPart], { type: pic.format }) : null,
    };
  } catch {
    return { title, artist: 'Unknown artist', cover: null };
  }
}
