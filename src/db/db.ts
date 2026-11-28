import Dexie, { type Table } from 'dexie';

export interface PageRow {
  id: string;
  title: string;
  /** BlockNote document JSON. */
  content: unknown[];
  createdAt: number;
  updatedAt: number;
}

export interface FileRow {
  id: string;
  name: string;
  type: string;
  blob: Blob;
}

/** [base, splatter] vinyl colors taken from the cover. */
export type Palette = [string, string];

export interface TrackRow {
  id: string;
  title: string;
  artist: string;
  audio: Blob;
  cover: Blob;
  palette: Palette;
  addedAt: number;
}

/** Single row (id 'state'): what the player restores after a refresh. */
export interface PlayerStateRow {
  id: 'state';
  currentId: string | null;
  volume: number;
  position: number;
}

class MiniDB extends Dexie {
  pages!: Table<PageRow, string>;
  files!: Table<FileRow, string>;
  tracks!: Table<TrackRow, string>;
  player!: Table<PlayerStateRow, string>;

  constructor() {
    super('mini-library');
    this.version(1).stores({ pages: 'id, createdAt, updatedAt', files: 'id' });
    // v2 only adds tables; pages and files are untouched.
    this.version(2).stores({ tracks: 'id, addedAt', player: 'id' });
  }
}

export const db = new MiniDB();

export function newPage(title = 'Untitled'): PageRow {
  const now = Date.now();
  return { id: crypto.randomUUID(), title, content: [], createdAt: now, updatedAt: now };
}

/** Create the first page once, even if two mounts race (StrictMode). */
export async function ensureOnePage(): Promise<PageRow[]> {
  return db.transaction('rw', db.pages, async () => {
    if ((await db.pages.count()) === 0) await db.pages.add(newPage('First page'));
    return db.pages.orderBy('createdAt').toArray();
  });
}
