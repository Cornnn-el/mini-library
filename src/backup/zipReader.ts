import { Unzip, UnzipInflate, UnzipPassThrough } from 'fflate';
import { BACKUP } from '../config';
import { BackupError, abortError } from './format';

interface Sink { data: (d: Uint8Array) => void; end: () => void }

/** Stream a zip from a Blob (or File) without loading it whole. `decide` picks a sink per entry. */
async function walkZip(blob: Blob, decide: (name: string) => Sink | null, signal?: AbortSignal, onRead?: (n: number) => void) {
  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  unzip.register(UnzipPassThrough);
  let open = 0;
  let failure: Error | null = null;
  unzip.onfile = (f) => {
    const sink = f.name.endsWith('/') ? null : decide(f.name);
    open++;
    f.ondata = (err, data, final) => {
      if (err) { failure = err; return; }
      sink?.data(data);
      if (final) { sink?.end(); open--; }
    };
    f.start();
  };
  const reader = blob.stream().getReader();
  try {
    for (;;) {
      if (signal?.aborted) throw abortError();
      const { done, value } = await reader.read();
      if (done) break;
      unzip.push(value, false);
      if (failure) throw failure;
      onRead?.(value.length);
    }
    unzip.push(new Uint8Array(0), true);
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') throw e;
    throw new BackupError(`This file is not a valid zip backup (${(e as Error)?.message ?? e}).`);
  } finally {
    reader.releaseLock?.();
  }
  if (failure) throw new BackupError(`This file is not a valid zip backup (${(failure as Error).message}).`);
  if (open > 0) throw new BackupError('This zip file is incomplete or damaged.');
}

export interface ZipScan {
  /** Every file inside: path -> uncompressed bytes. */
  entries: Map<string, number>;
  /** Text of manifest.json and data/*.json. */
  texts: Map<string, string>;
}

const isText = (n: string) => n === 'manifest.json' || (n.startsWith('data/') && n.endsWith('.json'));

/** Pass 1: list entries and read the small JSON files. Blob bytes are counted, not kept. */
export async function scanZip(blob: Blob, signal?: AbortSignal): Promise<ZipScan> {
  const entries = new Map<string, number>();
  const texts = new Map<string, string>();
  await walkZip(blob, (name) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    const keep = isText(name);
    return {
      data: (d) => { size += d.length; if (keep) chunks.push(d.slice()); },
      end: () => {
        entries.set(name, size);
        if (keep) {
          const all = new Uint8Array(size);
          let o = 0;
          for (const c of chunks) { all.set(c, o); o += c.length; }
          texts.set(name, new TextDecoder().decode(all));
        }
      },
    };
  }, signal);
  return { entries, texts };
}

/** Pass 2: pull the wanted entries out as Blobs. Gathered in pieces so big files can live on disk. */
export async function extractZipBlobs(blob: Blob, wanted: Set<string>, onBytes?: (n: number) => void, signal?: AbortSignal): Promise<Map<string, Blob>> {
  const out = new Map<string, Blob>();
  if (!wanted.size) return out;
  await walkZip(blob, (name) => {
    if (!wanted.has(name)) return null;
    const parts: BlobPart[] = [];
    let pending: Uint8Array[] = [];
    let pendingBytes = 0;
    const flush = () => { if (pending.length) { parts.push(new Blob(pending as BlobPart[])); pending = []; pendingBytes = 0; } };
    return {
      data: (d) => { pending.push(d.slice()); pendingBytes += d.length; onBytes?.(d.length); if (pendingBytes >= BACKUP.flushBytes) flush(); },
      end: () => { flush(); out.set(name, new Blob(parts)); },
    };
  }, signal);
  return out;
}
