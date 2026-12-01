import { useCallback, useEffect, useRef, useState } from 'react';
import { REVIEW } from '../../config';
import type { CardRow, ReviewRow, SettingsRow, VocabRow } from '../../db/db';
import { loadCards, loadVocab, recordFree, recordScheduled, undoAnswer } from './repo';
import { shouldRequeue } from './queue';
import { applyRating, makeScheduler, previewIntervals, type Rating, type Scheduler } from './scheduler';

export type Source = { kind: 'scheduled'; ids: string[] } | { kind: 'free'; cards: CardRow[] };

interface Undo { reviewId: string; before: CardRow; queueBefore: string[]; rating: Rating }
export interface Tally { answered: number; correct: number; ms: number; byRating: Record<Rating, number> }

const emptyTally = (): Tally => ({ answered: 0, correct: 0, ms: 0, byRating: { 1: 0, 2: 0, 3: 0, 4: 0 } });

/** One study session: the queue, the answers, undo. Cards and words are loaded once up front. */
export function useSession(source: Source, settings: SettingsRow) {
  const [ready, setReady] = useState(false);
  const [, tick] = useState(0);
  const cards = useRef(new Map<string, CardRow>());
  const words = useRef(new Map<string, VocabRow>());
  const queue = useRef<string[]>([]);
  const undo = useRef<Undo[]>([]);
  const tally = useRef(emptyTally());
  const sched = useRef<Scheduler>(makeScheduler(settings.desiredRetention));
  const shownAt = useRef(Date.now());
  const initial = useRef(0);
  const scheduled = source.kind === 'scheduled';
  const rerender = () => tick((n) => n + 1);

  useEffect(() => {
    let alive = true;
    (async () => {
      const list = source.kind === 'scheduled' ? [...(await loadCards(source.ids)).values()] : source.cards;
      const order = source.kind === 'scheduled' ? source.ids : list.map((c) => c.id);
      const vocab = await loadVocab(list.map((c) => c.vocabId));
      if (!alive) return;
      list.forEach((c) => cards.current.set(c.id, c));
      words.current = vocab;
      queue.current = order.filter((id) => { const c = cards.current.get(id); return c && vocab.has(c.vocabId); });
      initial.current = queue.current.length;
      shownAt.current = Date.now();
      setReady(true);
    })();
    return () => { alive = false; };
  }, [source]);

  const current = ready && queue.current.length ? cards.current.get(queue.current[0]) ?? null : null;
  const vocab = current ? words.current.get(current.vocabId) ?? null : null;

  const answer = useCallback(async (rating: Rating, correct?: boolean) => {
    const card = cards.current.get(queue.current[0]);
    if (!card) return;
    const now = Date.now();
    const review: ReviewRow = {
      id: crypto.randomUUID(), islandId: card.islandId, cardId: card.id, vocabId: card.vocabId, ts: now, rating,
      mode: scheduled ? 'scheduled' : 'free', ms: Math.min(REVIEW.maxCardMs, now - shownAt.current),
      correct: correct ?? rating >= 3, prevState: card.state,
    };
    const queueBefore = [...queue.current];
    queue.current.shift();
    if (scheduled) {
      const next = applyRating(card, rating, new Date(now), sched.current);
      cards.current.set(card.id, next);
      if (shouldRequeue(next, now, REVIEW.learnAheadMin * 60_000)) queue.current.push(card.id);
      await recordScheduled(next, review);
    } else {
      await recordFree(review);
    }
    undo.current.push({ reviewId: review.id, before: card, queueBefore, rating });
    if (undo.current.length > REVIEW.maxUndo) undo.current.shift();
    const t = tally.current;
    t.answered++; t.ms += review.ms; t.byRating[rating]++;
    if (review.correct) t.correct++;
    shownAt.current = Date.now();
    rerender();
  }, [scheduled]);

  const undoLast = useCallback(async () => {
    const u = undo.current.pop();
    if (!u) return;
    await undoAnswer(scheduled ? u.before : null, u.reviewId);
    cards.current.set(u.before.id, u.before);
    queue.current = u.queueBefore;
    const t = tally.current;
    t.answered--; t.byRating[u.rating]--; if (u.rating >= 3) t.correct--;
    shownAt.current = Date.now();
    rerender();
  }, [scheduled]);

  /** Button labels (Again 1m, Good 10m, ...) for the current card. */
  const preview = current && scheduled ? previewIntervals(current, new Date(), sched.current).labels : null;

  const remaining = { new: 0, learning: 0, review: 0 };
  for (const id of queue.current) {
    const st = cards.current.get(id)?.state;
    if (st === 'new') remaining.new++; else if (st === 'review') remaining.review++; else remaining.learning++;
  }

  return {
    ready, current, vocab, answer, undoLast, canUndo: undo.current.length > 0, preview, remaining,
    left: queue.current.length, total: initial.current, tally: tally.current, scheduled,
    finished: ready && queue.current.length === 0,
  };
}
