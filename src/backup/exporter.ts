import { BACKUP } from '../config';
import { normalizeSettings } from '../tracker/review/settings';
import { db, type FileRow, type TrackRow } from '../db/db';
import { BackupError, TABLE_NAMES, abortError, buildManifest, filePath, jsonPath, trackAudioPath, trackCoverPath, MANIFEST_PATH, type TableName } from './format';
import { ZipBuilder } from './zipWriter';

const table = (t: TableName) => (db as any)[t] as import('dexie').Table<any, string>;

/** Rows of one table, in id order, a batch at a time (so the tab never holds everything at once). */
async function* batches(t: TableName, signal?: AbortSignal): AsyncGenerator<any[]> {
  for (let offset = 0; ; offset += BACKUP.batchRows) {
    if (signal?.aborted) throw abortError();
    const rows = await table(t).orderBy(':id').offset(offset).limit(BACKUP.batchRows).toArray();
    if (!rows.length) return;
    yield rows;
    if (rows.length < BACKUP.batchRows) return;
  }
}

/** What goes into the JSON of one row: no blobs, no per-device values. */
function toJson(t: TableName, r: any, includeMusic: boolean): any {
  switch (t) {
    case 'files': { const f = r as FileRow; return { id: f.id, name: f.name, type: f.type, size: f.blob.size }; }
    case 'tracks': {
      const { audio, cover, audioMissing, ...rest } = r as TrackRow;
      return { ...rest, hasAudio: includeMusic && !audioMissing, hasCover: true, audioType: audio.type, coverType: cover.type };
    }
    // lastBackupAt and activeIslandId describe this device, not the data.
    case 'settings': { const { lastBackupAt, activeIslandId, ...rest } = r; return rest; }
    default: return r;
  }
}

async function blobBytes(): Promise<{ files: number; covers: number; audio: number }> {
  let files = 0, covers = 0, audio = 0;
  await db.files.each((f) => { files += f.blob.size; });
  await db.tracks.each((t) => { covers += t.cover.size; if (!t.audioMissing) audio += t.audio.size; });
  return { files, covers, audio };
}

async function jsonBytes(): Promise<number> {
  let n = 0;
  for (const t of TABLE_NAMES) for await (const rows of batches(t)) n += JSON.stringify(rows.map((r) => toJson(t, r, true))).length;
  return n;
}

/** Uncompressed size of the backup with and without the audio files (the zip is a bit smaller). */
export async function estimateSizes(): Promise<{ withoutMusic: number; withMusic: number }> {
  const [b, j] = await Promise.all([blobBytes(), jsonBytes()]);
  const base = b.files + b.covers + j;
  return { withoutMusic: base, withMusic: base + b.audio };
}

export interface ExportOptions {
  includeMusic: boolean;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  now?: Date;
  /** Record lastBackupAt when finished (default true). Cancelled exports never record it. */
  markDone?: boolean;
}

export async function exportBackup(o: ExportOptions): Promise<Blob> {
  const { includeMusic, signal } = o;
  if (signal?.aborted) throw abortError();
  const zip = new ZipBuilder();
  try {
    const counts = Object.fromEntries(await Promise.all(TABLE_NAMES.map(async (t) => [t, await table(t).count()]))) as Record<TableName, number>;
    const sizes = await blobBytes();
    if (sizes.files + sizes.covers + (includeMusic ? sizes.audio : 0) > BACKUP.maxZipBytes) {
      throw new BackupError('This backup would be larger than 4 GB, which the zip format used here cannot hold. Export without music files instead.');
    }
    const total = Math.max(1, TABLE_NAMES.length + sizes.files + sizes.covers + (includeMusic ? sizes.audio : 0));
    let done = 0;
    const report = () => o.onProgress?.(Math.min(0.99, done / total));
    const bytes = (n: number) => { done += n; report(); };

    const m = zip.json(MANIFEST_PATH);
    m.push(JSON.stringify(buildManifest({ dexieVersion: db.verno, now: o.now ?? new Date(), counts, includesMusic: includeMusic }), null, 2));
    m.end();

    for (const t of TABLE_NAMES) {
      const j = zip.json(jsonPath(t));
      j.push('[');
      let first = true;
      for await (const rows of batches(t, signal)) {
        j.push((first ? '' : ',') + rows.map((r) => JSON.stringify(toJson(t, r, includeMusic))).join(','));
        first = false;
      }
      j.push(']');
      j.end();
      done += 1;
      report();
    }

    for await (const rows of batches('files', signal)) {
      for (const f of rows as FileRow[]) await zip.blob(filePath(f.id), f.blob, bytes, signal);
    }
    for await (const rows of batches('tracks', signal)) {
      for (const t of rows as TrackRow[]) {
        await zip.blob(trackCoverPath(t.id), t.cover, bytes, signal);
        if (includeMusic && !t.audioMissing) await zip.blob(trackAudioPath(t.id), t.audio, bytes, signal);
      }
    }

    const out = zip.finish();
    if (signal?.aborted) throw abortError();
    if (o.markDone !== false) await markBackupDone(Date.now());
    o.onProgress?.(1);
    return out;
  } catch (e) {
    zip.abort();
    throw e;
  }
}

/** Remember a finished backup in the existing settings row (no schema change). */
export async function markBackupDone(ts: number) {
  const n = await db.settings.update('main', { lastBackupAt: ts });
  if (!n) await db.settings.put({ ...normalizeSettings(undefined), lastBackupAt: ts });
}

export function backupFileName(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `mini-library-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.zip`;
}
