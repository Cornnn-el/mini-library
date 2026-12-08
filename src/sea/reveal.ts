import { UNCHARTED, prefersReducedMotion } from '../config';

/** Eased 0..1 progress of a reveal that started at `t0` (seconds). A zero duration is already done. */
export function revealProgress(now: number, t0: number, dur: number): number {
  if (dur <= 0) return 1;
  const t = Math.min(1, Math.max(0, (now - t0) / dur));
  return t * t * (3 - 2 * t);
}

interface Vis { id: string; archived: boolean; slot?: number }
const visible = (r: Vis) => !r.archived && typeof r.slot === 'number';
export const visibleIds = (rows: Vis[]) => new Set(rows.filter(visible).map((r) => r.id));
/** Islands that are drawn now but were not before. */
export const newlyVisible = (prev: Set<string>, rows: Vis[]): string[] => rows.filter((r) => visible(r) && !prev.has(r.id)).map((r) => r.id);

export const nowSec = () => performance.now() / 1000;
export const revealSeconds = () => (prefersReducedMotion() ? 0.25 : UNCHARTED.revealSeconds);
/** Island id -> when its reveal started. Written by the watcher in SeaScene, read by IslandProxy. */
export const reveals = new Map<string, number>();
