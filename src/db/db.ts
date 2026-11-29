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
  lemma: string;
  type: VocabType;
  meaning: string;
  notes: string;
  tags: string[];
  level?: Level;
  register?: Register;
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
}

class MiniDB extends Dexie {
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
