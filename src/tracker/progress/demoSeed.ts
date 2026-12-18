/**
 * Dev-only demo data for the Progress tab. main.tsx imports this file only when `import.meta.env.DEV` is true and the URL has
 * `?seed=progress-demo`, so production builds never contain it. It creates one ordinary island called "Demo" (Italian) through the
 * normal repositories; delete it like any island. It never writes to another island's rows.
 */
import { db, type CardRow, type CardState, type Level, type ReviewRow, type StudyLogRow, type VocabRow, type VocabType } from '../../db/db';
import { createIsland, ensureDefaultIsland, saveActiveIsland } from '../../islands/repo';
import { packFor } from '../../languages/packs';
import { saveVocab } from '../vocab/repo';
import { LOG_CATEGORIES } from './studyLog';
import { addDays } from './stats';
import { studyDayKey } from '../review/studyDay';

const DAY = 86_400_000;
const ROLLOVER = 4;

const WORDS = `casa|house|noun;libro|book|noun;acqua|water|noun;pane|bread|noun;strada|street|noun;amico|friend|noun;tempo|time, weather|noun;città|city|noun;lavoro|work|noun;mano|hand|noun
treno|train|noun;finestra|window|noun;cucina|kitchen|noun;mattina|morning|noun;sera|evening|noun;notte|night|noun;giorno|day|noun;settimana|week|noun;anno|year|noun;mese|month|noun
mangiare|to eat|verb;bere|to drink|verb;parlare|to speak|verb;andare|to go|verb;venire|to come|verb;vedere|to see|verb;sapere|to know|verb;potere|to be able to|verb;volere|to want|verb;dovere|to have to|verb
capire|to understand|verb;dormire|to sleep|verb;aprire|to open|verb;chiudere|to close|verb;leggere|to read|verb;scrivere|to write|verb;comprare|to buy|verb;vendere|to sell|verb;cercare|to look for|verb;trovare|to find|verb
dare|to give|verb;prendere|to take|verb;mettere|to put|verb;partire|to leave|verb;arrivare|to arrive|verb;tornare|to return|verb;restare|to stay|verb;pensare|to think|verb;credere|to believe|verb;ricordare|to remember|verb
grande|big|adjective;piccolo|small|adjective;bello|beautiful|adjective;brutto|ugly|adjective;nuovo|new|adjective;vecchio|old|adjective;buono|good|adjective;cattivo|bad|adjective;caldo|hot|adjective;freddo|cold|adjective
facile|easy|adjective;difficile|difficult|adjective;lungo|long|adjective;corto|short|adjective;veloce|fast|adjective;lento|slow|adjective;felice|happy|adjective;triste|sad|adjective;stanco|tired|adjective;pieno|full|adjective
molto|very, a lot|adverb;poco|little|adverb;sempre|always|adverb;mai|never|adverb;spesso|often|adverb;ancora|still, again|adverb;già|already|adverb;presto|early, soon|adverb;tardi|late|adverb;insieme|together|adverb
in|in|preposition;su|on|preposition;con|with|preposition;per|for|preposition;tra|between|preposition;fra|among|preposition;da|from, at|preposition;di|of|preposition;sotto|under|preposition;dopo|after|preposition
io|I|pronoun;tu|you|pronoun;lui|he|pronoun;lei|she|pronoun;noi|we|pronoun;voi|you (pl.)|pronoun;loro|they|pronoun;chi|who|pronoun;che|what, that|pronoun;quale|which|pronoun
e|and|conjunction;ma|but|conjunction;perché|because, why|conjunction;quando|when|conjunction;se|if|conjunction;anche|also|conjunction;però|however|conjunction;oppure|or else|conjunction
buongiorno|good morning|phrase;buonasera|good evening|phrase;come stai?|how are you?|phrase;per favore|please|phrase;grazie mille|thank you very much|phrase;non importa|never mind|phrase;che peccato|what a pity|phrase;a presto|see you soon|phrase
in bocca al lupo|good luck|phrase;ci vediamo|see you|phrase;piacere|nice to meet you|phrase;scusi|excuse me|phrase;niente|nothing|other;qualcosa|something|other;ogni|every|other;tutto|all|other;nessuno|nobody|other;altro|other|other
fratello|brother|noun;sorella|sister|noun;scuola|school|noun;negozio|shop|noun;ospedale|hospital|noun;piazza|square|noun;ponte|bridge|noun;mare|sea|noun;montagna|mountain|noun;fiume|river|noun
camminare|to walk|verb;correre|to run|verb;cantare|to sing|verb;ballare|to dance|verb;giocare|to play|verb;lavorare|to work|verb;studiare|to study|verb;viaggiare|to travel|verb;cucinare|to cook|verb;pagare|to pay|verb
strano|strange|adjective;ricco|rich|adjective;povero|poor|adjective;forte|strong|adjective;debole|weak|adjective;sicuro|safe, sure|adjective`
  .split(/[;\n]/).map((s) => s.split('|') as [string, string, VocabType]);

/** Small deterministic generator: the same seed always gives the same demo. */
function rng(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

export async function seedProgressDemo(): Promise<void> {
  await ensureDefaultIsland();
  if ((await db.islands.toArray()).some((i) => i.name === 'Demo')) { console.info('[seed] island "Demo" already exists, nothing done'); return; }
  const rand = rng(15);
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
  const island = await createIsland({ name: 'Demo', kind: 'language', languageCode: 'it', themeId: 'mediterranean', buildingName: 'Biblioteca' });
  const pack = packFor(island);
  const now = Date.now();
  const levels: (Level | undefined)[] = ['A1', 'A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'C1', undefined];

  // Words arrive in bursts with a few quiet weeks, about 7 months back.
  const vocab: VocabRow[] = WORDS.map(([lemma, meaning, type], i) => {
    const ago = i < 20 ? 200 - Math.floor(rand() * 15) : Math.floor(200 * (1 - Math.pow(rand(), 0.6)));
    const t = now - ago * DAY + Math.floor(rand() * 10) * 3_600_000;
    return {
      id: crypto.randomUUID(), islandId: island.id, lemma, type, meaning, notes: '', tags: rand() < 0.3 ? [pick(['travel', 'food', 'daily'])] : [],
      level: pick(levels), examples: [], suspended: i % 17 === 5, createdAt: t, updatedAt: t,
    };
  });
  for (const v of vocab) await saveVocab(v, pack);

  const cards = await db.cards.where('islandId').equals(island.id).toArray();
  const reviews: ReviewRow[] = [];
  const updated: CardRow[] = [];
  const gap = (d: number) => (d >= 40 && d <= 44) || (d >= 70 && d <= 72) || d === 20; // quiet days
  const at = (d: number) => now - d * DAY - Math.floor(rand() * 9 * 3_600_000) + 3_600_000 * 2;

  for (const c of cards) {
    if (c.suspended) continue;
    const word = vocab.find((v) => v.id === c.vocabId)!;
    const born = Math.max(1, Math.min(89, Math.floor((now - word.createdAt) / DAY)));
    const roll = rand();
    if (roll < 0.18) continue; // stays new
    const push = (d: number, prev: CardState, rating: ReviewRow['rating'], mode: ReviewRow['mode'] = 'scheduled') => {
      if (gap(d)) return;
      reviews.push({ id: crypto.randomUUID(), islandId: island.id, cardId: c.id, vocabId: c.vocabId, ts: at(d), rating, mode, ms: 2500 + Math.floor(rand() * 9000), prevState: prev });
    };
    let d = born, interval = 1, state: CardState = 'learning';
    push(d, 'new', 3);
    if (roll < 0.33) { updated.push({ ...c, state: 'learning', due: now + 600_000, stability: 0.5, lastReview: at(d), reps: 1 }); continue; }
    while (d - interval > 0) {
      d -= interval;
      const lapse = rand() < 0.12;
      push(d, 'review', lapse ? 1 : pick([2, 3, 3, 3, 4] as const));
      if (rand() < 0.15) push(d, 'review', 3, 'free');
      interval = lapse ? 2 : Math.round(interval * (1.8 + rand() * 1.2)) + 1;
      state = lapse ? 'relearning' : 'review';
    }
    const last = Math.max(d, 0);
    updated.push({ ...c, state, stability: interval, due: now - last * DAY + interval * DAY, lastReview: at(last), reps: 3, lapses: state === 'relearning' ? 1 : 0 });
  }
  await db.transaction('rw', db.cards, db.reviews, async () => { await db.cards.bulkPut(updated); await db.reviews.bulkAdd(reviews); });

  const today = studyDayKey(now, ROLLOVER);
  const log: StudyLogRow[] = [];
  for (let d = 0; d < 90; d++) {
    if (gap(d) || rand() < 0.55) continue;
    const cat = pick(LOG_CATEGORIES);
    log.push({ id: crypto.randomUUID(), islandId: island.id, date: addDays(today, -d), minutes: 10 + Math.floor(rand() * 8) * 5, category: cat.id, note: `${cat.label} practice` });
  }
  await db.studyLog.bulkAdd(log);
  await saveActiveIsland(island.id);
  console.info(`[seed] Demo island: ${vocab.length} words, ${cards.length} cards, ${reviews.length} reviews, ${log.length} log entries`);
}
