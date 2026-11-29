import { create } from 'zustand';
import { TRACKER } from '../../config';

interface HintState { msg: string | null; show: (msg: string) => void }
let timer: number | undefined;

/** One small message at a time (e.g. "no German voice installed"). */
export const useHint = create<HintState>((set) => ({
  msg: null,
  show: (msg) => {
    set({ msg });
    clearTimeout(timer);
    timer = window.setTimeout(() => set({ msg: null }), TRACKER.hintMs);
  },
}));
