import type { CardRow } from '../../db/db';

export interface QueueInput {
  now: number;
  dayEnd: number;
  newLeft: number;
  reviewsLeft: number;
  /** Words that already had a card introduced today: their other new cards wait until tomorrow. */
  introducedVocab: Set<string>;
  learnAheadMs: number;
}
export interface QueuePlan { ids: string[]; counts: { learning: number; review: number; new: number } }

const KIND_ORDER = ['recognition', 'production', 'article', 'cloze'];

/** Which cards to study now: learning, then reviews due today, then new cards (one per word). */
export function buildQueue(cards: CardRow[], q: QueueInput): QueuePlan {
  const live = cards.filter((c) => !c.suspended);
  const learning = live
    .filter((c) => (c.state === 'learning' || c.state === 'relearning') && c.due <= q.now + q.learnAheadMs)
    .sort((a, b) => a.due - b.due);
  const review = live
    .filter((c) => c.state === 'review' && c.due < q.dayEnd)
    .sort((a, b) => a.due - b.due)
    .slice(0, Math.max(0, q.reviewsLeft));

  const seen = new Set(q.introducedVocab);
  const fresh: CardRow[] = [];
  const candidates = live
    .filter((c) => c.state === 'new')
    .sort((a, b) => a.createdAt - b.createdAt || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  for (const c of candidates) {
    if (fresh.length >= q.newLeft) break;
    if (seen.has(c.vocabId)) continue;
    seen.add(c.vocabId);
    fresh.push(c);
  }
  return {
    ids: [...learning, ...review, ...fresh].map((c) => c.id),
    counts: { learning: learning.length, review: review.length, new: fresh.length },
  };
}

/** After an answer: does this card come back later in the same session? */
export function shouldRequeue(c: CardRow, now: number, learnAheadMs: number): boolean {
  return (c.state === 'learning' || c.state === 'relearning') && c.due <= now + learnAheadMs;
}
