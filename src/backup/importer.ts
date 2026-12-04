import { PLAYER } from '../config';
import { DEFAULT_ISLAND_ID, defaultGermanIsland } from '../islands/model';
import { resolveImportSlots } from '../sea/slots';
import { db, type CardRow, type FileRow, type TrackRow } from '../db/db';
import { normalizeSettings } from '../tracker/review/settings';
import {
  BackupError, FORMAT_VERSION, MANIFEST_PATH, TABLE_NAMES, filePath, jsonPath, migrateBackup, trackAudioPath, trackCoverPath,
  validateManifest, type Manifest, type RawBackup, type TableName,
} from './format';
import { planMerge, type MergePlan } from './merge';
import { extractZipBlobs, scanZip } from './zipReader';

const table = (t: TableName) => (db as any)[t] as import('dexie').Table<any, string>;
const now = () => Date.now();

export interface ParsedBackup {
  file: Blob;
  raw: RawBackup;
  manifest: Manifest;
  /** Every file inside the zip: path -> bytes. */
  entries: Map<string, number>;
  warnings: string[];
}

/** Step 1: read and check the file. Writes nothing. Throws BackupError with a readable message. */
export async function parseBackup(file: Blob, signal?: AbortSignal): Promise<ParsedBackup> {
  const { entries, texts } = await scanZip(file, signal);
  if (entries.size === 0) throw new BackupError('This file is not a valid zip backup.');
  const mText = texts.get(MANIFEST_PATH);
  if (mText === undefined) throw new BackupError('This zip has no manifest.json, so it is not a Mini Library backup.');
  let mJson: unknown;
  try { mJson = JSON.parse(mText); } catch { throw new BackupError('Could not read manifest.json (it is not valid JSON).'); }
  const v = validateManifest(mJson);
  if (!v.ok) throw new BackupError(v.error);

  const warnings: string[] = [];
  const tables: RawBackup['tables'] = {};
  for (const t of TABLE_NAMES) {
    const text = texts.get(jsonPath(t));
    if (text === undefined) continue; // optional: a missing table is an empty table
    let data: unknown;
    try { data = JSON.parse(text); } catch (e) { throw new BackupError(`Could not read ${jsonPath(t)}: ${(e as Error).message}`); }
    if (!Array.isArray(data)) throw new BackupError(`${jsonPath(t)} should be a list.`);
    const rows = data.filter((r) => r && typeof r === 'object' && typeof r.id === 'string');
    if (rows.length < data.length) warnings.push(`${data.length - rows.length} unreadable ${t} record(s) will be skipped.`);
    tables[t] = rows;
  }

  const migrated = migrateBackup({ manifest: v.manifest, tables }, v.manifest.formatVersion, FORMAT_VERSION);

  // Rows must belong to an island the backup contains. Anything else goes to the German island, so no data is lost.
  const known = new Set((migrated.tables.islands ?? []).map((i) => i.id));
  let stray = 0;
  for (const t of ['pages', 'vocab', 'cards', 'reviews', 'studyLog'] as const) {
    for (const r of migrated.tables[t] ?? []) if (!r.islandId || !known.has(r.islandId)) { r.islandId = DEFAULT_ISLAND_ID; stray++; }
  }
  if (stray) {
    if (!known.has(DEFAULT_ISLAND_ID)) migrated.tables.islands = [...(migrated.tables.islands ?? []), { ...defaultGermanIsland(), updatedAt: 0 }];
    warnings.push(`${stray} record(s) pointed at an island that is not in the backup. They were attached to the German island.`);
  }

  const missing: string[] = [];
  for (const f of migrated.tables.files ?? []) if (!entries.has(filePath(f.id))) missing.push(filePath(f.id));
  for (const t of migrated.tables.tracks ?? []) {
    if (!entries.has(trackCoverPath(t.id))) missing.push(trackCoverPath(t.id));
    t.hasAudio = entries.has(trackAudioPath(t.id)); // what is really inside wins over what the JSON says
  }
  if (missing.length) {
    const shown = missing.slice(0, 3).join(', ');
    throw new BackupError(`The backup is incomplete: ${missing.length} file(s) are missing (${shown}${missing.length > 3 ? ', ...' : ''}).`);
  }
  return { file, raw: migrated, manifest: migrated.manifest, entries, warnings };
}

export type Mode = 'merge' | 'replace';
export interface TableCounts { incoming: number; add: number; update: number; skip: number }

export interface ImportPreview {
  mode: Mode;
  manifest: Manifest;
  size: number;
  tables: Record<TableName, TableCounts>;
  /** Rows now in the app: a replace removes them. */
  current: Record<TableName, number>;
  /** Songs that will have no audio file after the import. */
  audioMissing: number;
  warnings: string[];
}

interface Plans {
  plans: Record<TableName, MergePlan>;
  /** Backup card id -> id of the card this device already has for the same word and card type. */
  cardRemap: Map<string, string>;
}

const dedupe = (rows: any[]) => { const seen = new Set<string>(); return rows.filter((r) => !seen.has(r.id) && !!seen.add(r.id)); };

async function mergePlans(p: ParsedBackup): Promise<Plans> {
  const plans = {} as Record<TableName, MergePlan>;
  const cardRemap = new Map<string, string>();
  for (const t of TABLE_NAMES) {
    let incoming = p.raw.tables[t] ?? [];
    const existing = new Map<string, any>();
    const ids = [...new Set(incoming.map((r) => r.id as string))];
    (await table(t).bulkGet(ids)).forEach((r) => { if (r) existing.set(r.id, r); });
    let extraSkip = 0;
    if (t === 'cards' && incoming.length) {
      // The same word may have got its cards under other ids on this device: keep this device's card.
      const local = await db.cards.where('vocabId').anyOf([...new Set(incoming.map((c) => c.vocabId))]).toArray();
      const byKey = new Map(local.map((c) => [`${c.vocabId}|${c.key}`, c.id]));
      incoming = incoming.filter((c) => {
        const other = byKey.get(`${c.vocabId}|${c.key}`);
        if (other && other !== c.id) { cardRemap.set(c.id, other); extraSkip++; return false; }
        return true;
      });
    }
    const plan = planMerge(t, existing, incoming);
    plan.skip += extraSkip;
    plans[t] = plan;
  }
  return { plans, cardRemap };
}

export async function previewImport(p: ParsedBackup, mode: Mode): Promise<ImportPreview> {
  const tables = {} as Record<TableName, TableCounts>;
  const current = Object.fromEntries(await Promise.all(TABLE_NAMES.map(async (t) => [t, await table(t).count()]))) as Record<TableName, number>;
  let audioMissing = 0;
  if (mode === 'merge') {
    const { plans } = await mergePlans(p);
    for (const t of TABLE_NAMES) {
      const pl = plans[t];
      tables[t] = { incoming: (p.raw.tables[t] ?? []).length, add: pl.add.length, update: pl.update.length, skip: pl.skip };
    }
    audioMissing = plans.tracks.add.filter((r) => !r.hasAudio).length;
  } else {
    for (const t of TABLE_NAMES) {
      const n = dedupe(p.raw.tables[t] ?? []).length;
      tables[t] = { incoming: (p.raw.tables[t] ?? []).length, add: n, update: 0, skip: (p.raw.tables[t] ?? []).length - n };
    }
    audioMissing = dedupe(p.raw.tables.tracks ?? []).filter((r) => !r.hasAudio).length;
  }
  return { mode, manifest: p.manifest, size: (p.file as Blob).size, tables, current, audioMissing, warnings: p.warnings };
}

/** Island rows to write, with slots resolved against the islands already here (see resolveImportSlots). */
function withSlots(rows: any[], existing: any[]): any[] {
  const map = resolveImportSlots(existing, rows, (m) => { if (import.meta.env?.DEV) console.warn('[slots]', m); });
  return rows.map((r) => { const { slot: _drop, ...rest } = r; const s = map.get(r.id); return s === undefined ? rest : { ...rest, slot: s }; });
}

/* ---- building DB rows from backup JSON, tolerant of missing optional fields ---- */

const retype = (b: Blob | undefined, type?: string) => (b && type ? b.slice(0, b.size, type) : b);

function buildRow(t: TableName, r: any, blobs: Map<string, Blob>): any {
  const n = now();
  switch (t) {
    case 'islands': return {
      name: 'Island', kind: 'language', themeId: 'german', seed: 1, buildingName: 'Bibliothek', archived: false, order: 0, ...r,
      createdAt: r.createdAt ?? r.updatedAt ?? n, updatedAt: r.updatedAt ?? r.createdAt ?? n,
    };
    case 'pages': return { title: 'Untitled', content: [], islandId: DEFAULT_ISLAND_ID, parentId: null, order: 0, ...r, createdAt: r.createdAt ?? r.updatedAt ?? n, updatedAt: r.updatedAt ?? r.createdAt ?? n } satisfies Record<string, unknown>;
    case 'files': {
      const row: FileRow = { id: r.id, name: r.name ?? 'file', type: r.type ?? '', blob: retype(blobs.get(filePath(r.id)), r.type)! };
      return row;
    }
    case 'tracks': {
      const audio = r.hasAudio ? retype(blobs.get(trackAudioPath(r.id)), r.audioType) : undefined;
      const row: TrackRow = {
        id: r.id, title: r.title ?? 'Untitled', artist: r.artist ?? '', palette: r.palette ?? PLAYER.fallbackPalette, addedAt: r.addedAt ?? n,
        audio: audio ?? new Blob([], { type: r.audioType || 'audio/mpeg' }),
        cover: retype(blobs.get(trackCoverPath(r.id)), r.coverType)!,
        ...(audio ? {} : { audioMissing: true }),
      };
      return row;
    }
    case 'player': return { id: 'state', currentId: r.currentId ?? null, volume: r.volume ?? PLAYER.defaultVolume, position: r.position ?? 0 };
    case 'vocab': return { islandId: DEFAULT_ISLAND_ID, type: 'other', meaning: '', notes: '', tags: [], examples: [], suspended: false, ...r, createdAt: r.createdAt ?? r.updatedAt ?? n, updatedAt: r.updatedAt ?? r.createdAt ?? n };
    case 'cards': return { islandId: DEFAULT_ISLAND_ID, state: 'new', due: n, suspended: false, ...r, createdAt: r.createdAt ?? n } satisfies Partial<CardRow>;
    case 'settings': return normalizeSettings({ ...r, id: 'main' });
    case 'reviews':
    case 'studyLog': return { islandId: DEFAULT_ISLAND_ID, ...r };
    default: return r;
  }
}

export interface ImportOptions { onProgress?: (fraction: number) => void; signal?: AbortSignal }
export interface ImportResult { mode: Mode; tables: Record<TableName, { added: number; updated: number; skipped: number }> }

/** Blob files this import needs out of the zip. */
function wantedBlobs(rows: Partial<Record<TableName, any[]>>): Set<string> {
  const w = new Set<string>();
  for (const f of rows.files ?? []) w.add(filePath(f.id));
  for (const t of rows.tracks ?? []) { w.add(trackCoverPath(t.id)); if (t.hasAudio) w.add(trackAudioPath(t.id)); }
  return w;
}

/**
 * Step 2: write. Blobs are pulled out of the zip first (nothing written yet), then ONE transaction
 * over all tables does the work. If anything throws, Dexie rolls the whole transaction back.
 */
export async function runImport(p: ParsedBackup, mode: Mode, o: ImportOptions = {}): Promise<ImportResult> {
  const report = (f: number) => o.onProgress?.(Math.min(1, f));
  let merge: Plans | null = null;
  let toWrite: Partial<Record<TableName, any[]>>;
  if (mode === 'merge') {
    merge = await mergePlans(p);
    toWrite = Object.fromEntries(TABLE_NAMES.map((t) => [t, [...merge!.plans[t].add, ...merge!.plans[t].update]]));
  } else {
    toWrite = Object.fromEntries(TABLE_NAMES.map((t) => [t, dedupe(p.raw.tables[t] ?? [])]));
  }

  const wanted = wantedBlobs(toWrite);
  // In a merge, a track that only gets its audio back keeps its own cover.
  if (merge) for (const r of merge.plans.tracks.update) wanted.delete(trackCoverPath(r.id));
  let read = 0;
  const totalBytes = Math.max(1, [...wanted].reduce((s, k) => s + (p.entries.get(k) ?? 0), 0));
  const blobs = await extractZipBlobs(p.file, wanted, (n) => { read += n; report((read / totalBytes) * 0.85); }, o.signal);
  report(0.85);

  const result = Object.fromEntries(TABLE_NAMES.map((t) => [t, { added: 0, updated: 0, skipped: 0 }])) as ImportResult['tables'];
  const all = TABLE_NAMES.map(table);

  await db.transaction('rw', all, async () => {
    if (mode === 'replace') {
      const cur = await db.settings.get('main');
      const keep = { lastBackupAt: cur?.lastBackupAt, activeIslandId: cur?.activeIslandId };
      await Promise.all(all.map((t) => t.clear()));
      for (const t of TABLE_NAMES) {
        let rows = (toWrite[t] ?? []).map((r) => buildRow(t, r, blobs));
        if (t === 'islands') rows = withSlots(rows, []);
        // This device's own values survive a restore.
        if (t === 'settings' && (keep.lastBackupAt !== undefined || keep.activeIslandId)) rows = [normalizeSettings({ ...(rows[0] ?? {}), ...keep })];
        if (rows.length) await table(t).bulkAdd(rows);
        result[t].added = rows.length;
        result[t].skipped = (p.raw.tables[t] ?? []).length - rows.length;
      }
    } else {
      const { plans, cardRemap } = merge!;
      for (const t of TABLE_NAMES) {
        const pl = plans[t];
        let adds = pl.add.map((r) => buildRow(t, r, blobs));
        if (t === 'islands') adds = withSlots(adds, await db.islands.toArray());
        if (t === 'reviews') adds = adds.map((r) => (cardRemap.has(r.cardId) ? { ...r, cardId: cardRemap.get(r.cardId) } : r));
        let ups: any[];
        if (t === 'tracks') {
          ups = [];
          for (const r of pl.update) {
            const cur = await db.tracks.get(r.id);
            const audio = retype(blobs.get(trackAudioPath(r.id)), r.audioType);
            if (cur && audio) { const { audioMissing, ...rest } = cur; ups.push({ ...rest, audio }); }
          }
        } else ups = pl.update.map((r) => buildRow(t, r, blobs));
        if (t === 'islands') ups = withSlots(ups, await db.islands.toArray());
        if (adds.length || ups.length) await table(t).bulkPut([...adds, ...ups]);
        result[t] = { added: adds.length, updated: ups.length, skipped: pl.skip };
      }
    }
  });
  report(1);
  return { mode, tables: result };
}

/** Remove everything (notes, files, vocabulary, history, settings, music). */
export async function deleteAllData() {
  await db.transaction('rw', TABLE_NAMES.map(table), async () => { await Promise.all(TABLE_NAMES.map((t) => table(t).clear())); });
}
