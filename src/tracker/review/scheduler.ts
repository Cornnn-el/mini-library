import { createEmptyCard, fsrs, generatorParameters, State, type Card, type FSRS, type Grade } from 'ts-fsrs';
import type { CardRow, CardState } from '../../db/db';

export type Scheduler = FSRS;
export type Rating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy

/** FSRS scheduler for a target retention. Fuzz spreads due dates a little; tests switch it off. */
export const makeScheduler = (retention: number, fuzz = true): Scheduler =>
  fsrs(generatorParameters({ request_retention: retention, enable_fuzz: fuzz }));

const TO_FSRS: Record<CardState, State> = { new: State.New, learning: State.Learning, review: State.Review, relearning: State.Relearning };
const FROM_FSRS: CardState[] = ['new', 'learning', 'review', 'relearning'];

export function toFsrsCard(c: CardRow, now: Date): Card {
  if (c.state === 'new') return createEmptyCard(now);
  return {
    due: new Date(c.due), stability: c.stability ?? 0, difficulty: c.difficulty ?? 0, elapsed_days: c.elapsedDays ?? 0,
    scheduled_days: c.scheduledDays ?? 0, learning_steps: c.learningSteps ?? 0, reps: c.reps ?? 0, lapses: c.lapses ?? 0,
    state: TO_FSRS[c.state], last_review: c.lastReview ? new Date(c.lastReview) : undefined,
  };
}

function fromFsrs(c: CardRow, out: Card): CardRow {
  return {
    ...c, state: FROM_FSRS[out.state], due: out.due.getTime(), stability: out.stability, difficulty: out.difficulty,
    elapsedDays: out.elapsed_days, scheduledDays: out.scheduled_days, learningSteps: out.learning_steps,
    reps: out.reps, lapses: out.lapses, lastReview: out.last_review ? new Date(out.last_review).getTime() : undefined,
  };
}

/** The card after answering with `rating`. Pure: returns a new row. */
export function applyRating(c: CardRow, rating: Rating, now: Date, s: Scheduler): CardRow {
  return fromFsrs(c, s.next(toFsrsCard(c, now), now, rating as Grade).card);
}

export function formatInterval(ms: number): string {
  const min = ms / 60_000;
  if (min < 1) return '<1m';
  if (min < 60) return `${Math.round(min)}m`;
  const h = min / 60;
  if (h < 24) return `${Math.round(h)}h`;
  const d = h / 24;
  if (d < 30) return `${Math.round(d)}d`;
  const trim = (x: number) => String(Math.round(x * 10) / 10);
  if (d < 365) return `${trim(d / 30)}mo`;
  return `${trim(d / 365)}y`;
}

/** What each of the four buttons would schedule, for the labels under the buttons. */
export function previewIntervals(c: CardRow, now: Date, s: Scheduler) {
  const rec = s.repeat(toFsrsCard(c, now), now);
  const ms = {} as Record<Rating, number>;
  const labels = {} as Record<Rating, string>;
  for (const r of [1, 2, 3, 4] as Rating[]) {
    ms[r] = rec[r as Grade].card.due.getTime() - now.getTime();
    labels[r] = formatInterval(ms[r]);
  }
  return { ms, labels };
}
