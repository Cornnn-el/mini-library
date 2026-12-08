import { create } from 'zustand';

/** The "chart this island" form at sea. `creating` is the short moment while the island is written to the database. */
export type ChartPhase = 'closed' | 'open' | 'creating';
export type ChartEvent = 'open' | 'confirm' | 'done' | 'fail' | 'cancel';

export function chartReduce(p: ChartPhase, e: ChartEvent): ChartPhase {
  switch (e) {
    case 'open': return p === 'closed' ? 'open' : p;
    case 'confirm': return p === 'open' ? 'creating' : p;
    case 'done': return p === 'creating' ? 'closed' : p;
    case 'fail': return p === 'creating' ? 'open' : p;
    case 'cancel': return p === 'open' ? 'closed' : p; // Esc and the Cancel button; ignored while writing
  }
}

export const useChart = create<{ phase: ChartPhase; dispatch: (e: ChartEvent) => void }>((set) => ({
  phase: 'closed',
  dispatch: (e) => set((s) => ({ phase: chartReduce(s.phase, e) })),
}));
