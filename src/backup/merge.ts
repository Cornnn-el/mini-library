import type { TableName } from './format';

export type Decision = 'add' | 'update' | 'skip';

/**
 * Merge rule for ONE incoming record. Never deletes. Same id:
 *  - islands, pages, vocab: newer updatedAt wins (tie keeps existing)
 *  - cards: the more recently reviewed one wins (its schedule is the newer truth)
 *  - reviews: append-only, existing is kept
 *  - tracks: existing is kept, except it gets its missing audio back
 *  - everything else has no updatedAt: existing is kept
 */
export function decideMerge(table: TableName, existing: any, incoming: any): Decision {
  if (!existing) return 'add';
  switch (table) {
    case 'islands':
    case 'pages':
    case 'vocab':
      return (incoming.updatedAt ?? 0) > (existing.updatedAt ?? 0) ? 'update' : 'skip';
    case 'cards':
      return (incoming.lastReview ?? 0) > (existing.lastReview ?? 0) ? 'update' : 'skip';
    case 'tracks':
      return existing.audioMissing && incoming.hasAudio ? 'update' : 'skip';
    default:
      return 'skip';
  }
}

export interface MergePlan { add: any[]; update: any[]; skip: number }

export function planMerge(table: TableName, existing: Map<string, any>, incoming: any[]): MergePlan {
  const plan: MergePlan = { add: [], update: [], skip: 0 };
  const seen = new Set<string>();
  for (const row of incoming) {
    if (seen.has(row.id)) { plan.skip++; continue; }
    seen.add(row.id);
    const d = decideMerge(table, existing.get(row.id), row);
    if (d === 'skip') plan.skip++; else plan[d].push(row);
  }
  return plan;
}
