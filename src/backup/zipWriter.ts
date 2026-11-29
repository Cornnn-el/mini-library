import { Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import { BACKUP } from '../config';
import { abortError } from './format';

const te = new TextEncoder();

/**
 * Streaming zip into a Blob. fflate's Zip emits finished chunks as we push data in; we gather
 * them and hand them to a Blob every few MB, so the browser can keep big parts on disk and the
 * JS heap never holds the whole archive. Stored (not deflated) for blobs: audio and images are
 * already compressed, and storing is fast.
 */
export class ZipBuilder {
  private parts: BlobPart[] = [];
  private pending: Uint8Array[] = [];
  private pendingBytes = 0;
  private failure: Error | null = null;
  private zip: Zip;

  constructor() {
    this.zip = new Zip((err, chunk) => {
      if (err) { this.failure = err; return; }
      this.pending.push(chunk);
      this.pendingBytes += chunk.length;
      if (this.pendingBytes >= BACKUP.flushBytes) this.flush();
    });
  }

  private flush() {
    if (!this.pending.length) return;
    this.parts.push(new Blob(this.pending as BlobPart[]));
    this.pending = [];
    this.pendingBytes = 0;
  }

  private check() { if (this.failure) throw this.failure; }

  /** Start a deflated text entry; push pieces, then end(). */
  json(path: string) {
    const f = new ZipDeflate(path, { level: 6 });
    this.zip.add(f);
    return {
      push: (s: string) => { f.push(te.encode(s), false); this.check(); },
      end: () => { f.push(new Uint8Array(0), true); this.check(); },
    };
  }

  /** Add a blob as a stored entry, reading it in pieces. */
  async blob(path: string, blob: Blob, onBytes?: (n: number) => void, signal?: AbortSignal) {
    const f = new ZipPassThrough(path);
    this.zip.add(f);
    const reader = blob.stream().getReader();
    try {
      for (;;) {
        if (signal?.aborted) throw abortError();
        const { done, value } = await reader.read();
        if (done) break;
        f.push(value, false);
        this.check();
        onBytes?.(value.length);
      }
    } finally {
      reader.releaseLock?.();
    }
    f.push(new Uint8Array(0), true);
    this.check();
  }

  finish(): Blob {
    this.zip.end();
    this.check();
    this.flush();
    return new Blob(this.parts, { type: 'application/zip' });
  }

  /** Give up: drop what we gathered. */
  abort() { this.parts = []; this.pending = []; try { this.zip.terminate(); } catch { /* ignore */ } }
}
