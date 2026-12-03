import { create } from 'zustand';
import { FADE_MS, FADE_MS_REDUCED, prefersReducedMotion } from '../config';
import { loadViewMode, nextViewMode, saveViewMode, type ViewMode } from '../world/viewMode';

export type Mode = 'world' | 'transition' | 'library';

interface AppState {
  mode: Mode;
  fading: boolean;
  nearDoor: boolean;
  /** Camera mode; remembered in localStorage and kept while the 2D library is open. */
  viewMode: ViewMode;
  toggleViewMode: () => void;
  notice: string | null;
  /** Bumped on library exit so the player re-spawns in front of the door. */
  spawnNonce: number;
  setNearDoor: (v: boolean) => void;
  setNotice: (v: string | null) => void;
  enterLibrary: () => Promise<void>;
  exitLibrary: () => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const fadeMs = () => (prefersReducedMotion() ? FADE_MS_REDUCED : FADE_MS);

export const useApp = create<AppState>((set, get) => ({
  mode: 'world',
  fading: false,
  nearDoor: false,
  viewMode: loadViewMode(),
  toggleViewMode: () => {
    const viewMode = nextViewMode(get().viewMode);
    saveViewMode(viewMode);
    set({ viewMode });
  },
  notice: null,
  spawnNonce: 0,
  setNearDoor: (nearDoor) => set({ nearDoor }),
  setNotice: (notice) => set({ notice }),

  async enterLibrary() {
    if (get().mode !== 'world') return;
    set({ mode: 'transition', fading: true });
    await wait(fadeMs());
    set({ mode: 'library', fading: false });
  },

  async exitLibrary() {
    if (get().mode !== 'library') return;
    set({ mode: 'transition', fading: true });
    await wait(fadeMs());
    set((s) => ({ mode: 'world', fading: false, nearDoor: false, spawnNonce: s.spawnNonce + 1 }));
  },
}));
