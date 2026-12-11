import Dexie, { type Table } from 'dexie';
import { defaultGermanIsland, DEFAULT_ISLAND_ID } from '../islands/model';

export type IslandKind = 'language' | 'topic';

/** A separate study space: its own notes, vocabulary, cards, reviews and study log. */
export interface IslandRow {
  id: string;
  name: string;
  kind: IslandKind;
  /** Language islands only: 'de', 'ja', 'es', ... */
  languageCode?: string;
  themeId: string;
  /** For future generated layouts. */
  seed: number;
  /** Text on the entrance sign. */
  buildingName: string;
  archived: boolean;
  order: number;
  /** Place on the sea ring (0-7). Optional: assigned lazily, see src/sea/slots.ts. */
  slot?: number;
  createdAt: number;
  updatedAt: number;
}

export interface PageRow {
  id: string;
  title: string;
  /** BlockNote document JSON. */
  content: unknown[];
  createdAt: number;
  updatedAt: number;
  islandId: string;
  /** null = top level. */
  parentId: string | null;
  /** Position among its siblings (0, 1, 2 ...). */
  order: number;
  /** One emoji. */
  icon?: string;
  /** id in the files table. */
  coverFileId?: string;
  /** Page appearance (Aa menu). All optional: a missing field means the default, see src/notes/pageSettings.ts. */
  fontStyle?: 'default' | 'serif' | 'mono';
  smallText?: boolean;
  fullWidth?: boolean;
  toc?: boolean;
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
  /** Set when a backup was restored without music: the song's details exist but the audio file does not. */
  audioMissing?: boolean;
}

/** Single row (id 'state'): what the player restores after a refresh. */
export interface PlayerStateRow {
  id: 'state';
  currentId: string | null;
  volume: number;
  position: number;
}

export type VocabType = 'noun' | 'verb' | 'adjective' | 'adverb' | 'preposition' | 'pronoun' | 'conjunction' | 'phrase' | 'other';
export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type Article = 'der' | 'die' | 'das';
/** How formal a word or phrase sounds (Sie vs du, "Guten Tag" vs "Hallo"). */
export type Register = 'formal' | 'neutral' | 'informal';
export type CaseName = 'Akkusativ' | 'Dativ' | 'Genitiv' | 'Wechsel';

export interface VerbInfo {
  auxiliary: 'haben' | 'sein' | 'both';
  separable: boolean;
  prefix?: string;
  irregular: boolean;
  praesens?: { ich?: string; du?: string; er?: string }; // only the forms that matter
  praeteritum?: string;
  partizip2?: string;
  reflexive?: boolean;
  case?: string;
}

export interface Example { de: string; tr?: string }

export interface VocabRow {
  id: string;
  islandId: string;
  lemma: string;
  type: VocabType;
  meaning: string;
  notes: string;
  tags: string[];
  level?: Level;
  register?: Register;
  /** Kana, pinyin or romanization (non-German language islands). */
  reading?: string;
  article?: Article;
  plural?: string;
  verb?: VerbInfo;
  adjective?: { comparative?: string; superlative?: string };
  preposition?: { cases: CaseName[] };
  examples: Example[];
  audioFileId?: string; // ids in the existing `files` table
  imageFileId?: string;
  suspended: boolean;
  createdAt: number;
  updatedAt: number;
}

export type CardKind = 'recognition' | 'production' | 'article' | 'cloze';
export type CardState = 'new' | 'learning' | 'review' | 'relearning';

/** FSRS scheduling fields are optional: a card that was never reviewed has none. */
export interface CardRow {
  id: string;
  islandId: string;
  vocabId: string;
  /** Stable identity per word: 'recognition', 'cloze:2', ... */
  key: string;
  kind: CardKind;
  clozeIndex?: number;
  state: CardState;
  due: number;
  suspended: boolean;
  createdAt: number;
  stability?: number;
  difficulty?: number;
  elapsedDays?: number;
  scheduledDays?: number;
  learningSteps?: number;
  reps?: number;
  lapses?: number;
  lastReview?: number;
}

export interface ReviewRow {
  id: string;
  islandId: string;
  cardId: string;
  vocabId: string;
  ts: number;
  rating: 1 | 2 | 3 | 4;
  mode: 'scheduled' | 'free';
  ms: number;
  correct?: boolean;
  /** Card state before this answer; tells new-card and review counts apart. */
  prevState?: CardState;
}

export interface StudyLogRow {
  id: string;
  islandId: string;
  date: string; // 'YYYY-MM-DD', local
  minutes?: number;
  category?: 'grammar' | 'listening' | 'speaking' | 'reading' | 'writing' | 'vocab' | 'other';
  note?: string;
  resource?: string;
}

export interface SettingsRow {
  id: 'main';
  newPerDay: number;
  maxReviewsPerDay: number;
  desiredRetention: number;
  lenientUmlaut: boolean;
  rolloverHour: number;
  autoplayAudio: boolean;
  dailyGoal: number;
  /** When the last backup export finished (ms). Per device, never exported. */
  lastBackupAt?: number;
  /** The island that is open. Kept when other settings are saved. */
  activeIslandId?: string;
}

class MiniDB extends Dexie {
  islands!: Table<IslandRow, string>;
  pages!: Table<PageRow, string>;
  files!: Table<FileRow, string>;
  tracks!: Table<TrackRow, string>;
  player!: Table<PlayerStateRow, string>;
  vocab!: Table<VocabRow, string>;
  cards!: Table<CardRow, string>;
  reviews!: Table<ReviewRow, string>;
  studyLog!: Table<StudyLogRow, string>;
  settings!: Table<SettingsRow, string>;

  constructor() {
    super('mini-library');
    this.version(1).stores({ pages: 'id, createdAt, updatedAt', files: 'id' });
    // v2 only adds tables; pages and files are untouched.
    this.version(2).stores({ tracks: 'id, addedAt', player: 'id' });
    // v3 (language tracker) only adds tables.
    this.version(3).stores({
      vocab: 'id, lemma, type, level, article, createdAt, updatedAt, *tags',
      cards: 'id, vocabId, key, kind, due',
      reviews: 'id, cardId, vocabId, ts',
      studyLog: 'id, date',
      settings: 'id',
    });
    // v4 (islands + nested pages). Adds the islands table and islandId indexes. Booleans and null cannot be
    // indexed, so pages are listed by islandId and the tree is built in memory. [islandId+ts] makes the
    // per-island daily review count a single range query.
    this.version(4)
      .stores({
        islands: 'id, order',
        pages: 'id, createdAt, updatedAt, islandId',
        vocab: 'id, lemma, type, level, article, createdAt, updatedAt, islandId, *tags',
        cards: 'id, vocabId, key, kind, due, islandId',
        reviews: 'id, cardId, vocabId, ts, islandId, [islandId+ts]',
        studyLog: 'id, date, islandId',
      })
      .upgrade(async (tx) => {
        await tx.table('islands').put(defaultGermanIsland());
        const pages = await tx.table('pages').orderBy('createdAt').toArray();
        await tx.table('pages').bulkPut(pages.map((p, i) => ({ ...p, islandId: DEFAULT_ISLAND_ID, parentId: null, order: i })));
        for (const t of ['vocab', 'cards', 'reviews', 'studyLog']) {
          await tx.table(t).toCollection().modify((r: { islandId?: string }) => { r.islandId = DEFAULT_ISLAND_ID; });
        }
      });
    // A brand-new database has nothing to upgrade, so it gets the first island here.
    this.on('populate', (tx) => { void tx.table('islands').put(defaultGermanIsland()); });
  }
}

export const db = new MiniDB();

export function newPage(islandId: string, title = 'Untitled', parentId: string | null = null, order = 0): PageRow {
  const now = Date.now();
  return { id: crypto.randomUUID(), title, content: [], createdAt: now, updatedAt: now, islandId, parentId, order };
}

/** Create the first page of an island once, even if two mounts race (StrictMode). */
export async function ensureOnePage(islandId: string): Promise<PageRow[]> {
  return db.transaction('rw', db.pages, async () => {
    if ((await db.pages.where('islandId').equals(islandId).count()) === 0) await db.pages.add(newPage(islandId, 'First page'));
    return db.pages.where('islandId').equals(islandId).toArray();
  });
}
