import { db, type CardRow, type CardState, type VocabRow } from '../../db/db';
import { deleteFileIds } from '../../db/files';
import type { LanguagePack } from '../../languages/packs';
import { deriveStatus, desiredCards, planCardSync, type WordStatus } from './cards';

/** Status per word, read without keeping the cards in memory. */
export async function loadStatuses(items: VocabRow[], islandId: string): Promise<Record<string, WordStatus>> {
  const states = new Map<string, CardState[]>();
  await db.cards.where('islandId').equals(islandId).each((c) => {
    const list = states.get(c.vocabId);
    if (list) list.push(c.state); else states.set(c.vocabId, [c.state]);
  });
  return Object.fromEntries(items.map((v) => [v.id, deriveStatus(v.suspended, states.get(v.id) ?? [])]));
}

/** Save a word and keep its cards in step, in one transaction. Existing cards keep their schedule. */
export async function saveVocab(v: VocabRow, pack?: LanguagePack): Promise<WordStatus> {
  return db.transaction('rw', db.vocab, db.cards, async () => {
    await db.vocab.put(v);
    const existing = await db.cards.where('vocabId').equals(v.id).toArray();
    const plan = planCardSync(existing, desiredCards(v, pack));
    const now = Date.now();
    const fresh: CardRow[] = plan.add.map((c) => ({
      id: crypto.randomUUID(), islandId: v.islandId, vocabId: v.id, key: c.key, kind: c.kind, clozeIndex: c.clozeIndex,
      state: 'new', due: now, suspended: v.suspended, createdAt: now,
    }));
    if (fresh.length) await db.cards.bulkAdd(fresh);
    if (plan.removeIds.length) await db.cards.bulkDelete(plan.removeIds);
    const keep = existing.filter((c) => !plan.removeIds.includes(c.id));
    const stale = keep.filter((c) => c.suspended !== v.suspended);
    if (stale.length) await db.cards.bulkPut(stale.map((c) => ({ ...c, suspended: v.suspended })));
    return deriveStatus(v.suspended, [...keep, ...fresh].map((c) => c.state));
  });
}

/** Delete a word, its cards and its attached files. Past reviews stay (they feed the progress stats). */
export async function deleteVocab(v: VocabRow) {
  await db.transaction('rw', db.vocab, db.cards, db.files, async () => {
    await db.cards.where('vocabId').equals(v.id).delete();
    await db.vocab.delete(v.id);
    await deleteFileIds([v.audioFileId, v.imageFileId]);
  });
}
