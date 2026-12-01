/** Backup file format: manifest, zip layout, version migration. Pure: no DB, no zip library. */
import { DEFAULT_ISLAND_ID, defaultGermanIsland } from '../islands/model';

export const APP_NAME = 'mini-library';
/** Bump when the zip layout or the JSON shape changes, and add a step to MIGRATIONS. */
export const FORMAT_VERSION = 2;

export const TABLE_NAMES = ['islands', 'pages', 'files', 'tracks', 'player', 'vocab', 'cards', 'reviews', 'studyLog', 'settings'] as const;
export type TableName = (typeof TABLE_NAMES)[number];

export interface Manifest {
  app: string;
  formatVersion: number;
  dexieVersion: number;
  exportedAt: string;
  counts: Record<TableName, number>;
  includesMusic: boolean;
}

/** A parsed backup before it is written anywhere. Rows are plain JSON (no blobs). */
export interface RawBackup {
  manifest: Manifest;
  tables: Partial<Record<TableName, any[]>>;
}

const zeroCounts = () => Object.fromEntries(TABLE_NAMES.map((t) => [t, 0])) as Record<TableName, number>;

export function buildManifest(o: { dexieVersion: number; now: Date; counts: Record<TableName, number>; includesMusic: boolean }): Manifest {
  return {
    app: APP_NAME, formatVersion: FORMAT_VERSION, dexieVersion: o.dexieVersion,
    exportedAt: o.now.toISOString(), counts: { ...o.counts }, includesMusic: o.includesMusic,
  };
}

export type ManifestResult = { ok: true; manifest: Manifest } | { ok: false; error: string };

export function validateManifest(raw: unknown): ManifestResult {
  const m = raw as Record<string, any> | null;
  if (!m || typeof m !== 'object' || m.app !== APP_NAME) return { ok: false, error: 'This file is not a Mini Library backup.' };
  const v = m.formatVersion;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return { ok: false, error: 'The backup has no valid format version.' };
  if (v > FORMAT_VERSION) {
    return { ok: false, error: `This backup was made by a newer version of the app (format ${v}; this app reads up to ${FORMAT_VERSION}). Please update the app and try again.` };
  }
  const counts = zeroCounts();
  for (const t of TABLE_NAMES) if (Number.isFinite(m.counts?.[t])) counts[t] = m.counts[t];
  return {
    ok: true,
    manifest: {
      app: APP_NAME, formatVersion: v, dexieVersion: Number.isFinite(m.dexieVersion) ? m.dexieVersion : 0,
      exportedAt: typeof m.exportedAt === 'string' ? m.exportedAt : '', counts, includesMusic: m.includesMusic === true,
    },
  };
}

/**
 * MIGRATIONS[n] upgrades a backup from format n to n + 1.
 * 1 -> 2 (islands): everything a v1 backup holds belongs to the default German island. That island is added
 * with updatedAt 0, so when it is merged into an app that already has a German island, the app's own island
 * (name, theme, sign) always wins and no second German island appears.
 */
export type MigrationSteps = Record<number, (b: RawBackup) => RawBackup>;
export const MIGRATIONS: MigrationSteps = {
  1: (b) => {
    const t = b.tables;
    const put = (rows: any[] | undefined) => rows?.map((r) => ({ ...r, islandId: r.islandId ?? DEFAULT_ISLAND_ID }));
    const pages = [...(t.pages ?? [])].sort((a, c) => (a.createdAt ?? 0) - (c.createdAt ?? 0));
    const order = new Map(pages.map((p, i) => [p.id, i]));
    const created = Date.parse(b.manifest.exportedAt);
    return {
      ...b,
      tables: {
        ...t,
        islands: t.islands?.length ? t.islands : [{ ...defaultGermanIsland(Number.isFinite(created) ? created : Date.now()), updatedAt: 0 }],
        pages: (t.pages ?? []).map((p) => ({ ...p, islandId: p.islandId ?? DEFAULT_ISLAND_ID, parentId: p.parentId ?? null, order: p.order ?? order.get(p.id) ?? 0 })),
        vocab: put(t.vocab), cards: put(t.cards), reviews: put(t.reviews), studyLog: put(t.studyLog),
      },
    };
  },
};

export function migrateBackup(b: RawBackup, from: number, to: number = FORMAT_VERSION, steps: MigrationSteps = MIGRATIONS): RawBackup {
  let cur = b;
  for (let v = from; v < to; v++) {
    const step = steps[v];
    if (!step) throw new Error(`No migration from backup format ${v} to ${v + 1}.`);
    const next = step(cur);
    cur = { ...next, manifest: { ...next.manifest, formatVersion: v + 1 } };
  }
  return cur;
}

/* ---- zip paths <-> ids. Ids are encoded so they can never add a folder or a "..". ---- */

const enc = (id: string) => encodeURIComponent(id).replace(/\./g, '%2E');
const dec = (s: string) => decodeURIComponent(s);

export const MANIFEST_PATH = 'manifest.json';
export const jsonPath = (t: TableName) => `data/${t}.json`;
export const filePath = (id: string) => `files/${enc(id)}`;
export const trackAudioPath = (id: string) => `tracks/${enc(id)}.audio`;
export const trackCoverPath = (id: string) => `tracks/${enc(id)}.cover`;

export type BlobRef = { kind: 'file' | 'trackAudio' | 'trackCover'; id: string };

export function parseBlobPath(p: string): BlobRef | null {
  try {
    if (p.startsWith('files/')) return p.length > 6 ? { kind: 'file', id: dec(p.slice(6)) } : null;
    if (p.startsWith('tracks/')) {
      const rest = p.slice(7);
      if (rest.endsWith('.audio')) return { kind: 'trackAudio', id: dec(rest.slice(0, -6)) };
      if (rest.endsWith('.cover')) return { kind: 'trackCover', id: dec(rest.slice(0, -6)) };
    }
  } catch { /* malformed escape: not ours */ }
  return null;
}
export const fileIdFromPath = (p: string) => { const r = parseBlobPath(p); return r?.kind === 'file' ? r.id : null; };

/** A problem the person can understand (bad file, newer version, ...). Shown as-is in the dialog. */
export class BackupError extends Error {
  constructor(message: string) { super(message); this.name = 'BackupError'; }
}

export const abortError = () => new DOMException('Cancelled', 'AbortError');
export const isAbort = (e: unknown) => (e as { name?: string } | null)?.name === 'AbortError';
