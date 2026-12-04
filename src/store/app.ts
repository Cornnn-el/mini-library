import { create } from 'zustand';
import { FADE_MS, FADE_MS_REDUCED, prefersReducedMotion } from '../config';
import { useIslands } from '../islands/store';
import { transition, type Mode, type ModeEvent, type Scene, type SpawnKind } from '../sea/modes';
import { loadViewMode, nextViewMode, saveViewMode, type ViewMode } from '../world/viewMode';

export type { Mode, Scene, SpawnKind } from '../sea/modes';

interface AppState {
  mode: Mode;
  /** Which 3D scene is loaded (or being loaded under the fade). */
  scene: Scene;
  /** Bumped every time a scene is unloaded and loaded again, so even town -> town really reloads. */
  epoch: number;
  /** "<scene>:<epoch>" once that scene is built; the fade waits for it. */
  loaded: string | null;
  /** Text shown under the fade while a scene loads. */
  loading: string | null;
  fading: boolean;
  nearDoor: boolean;
  /** Standing in the boarding circle at the pier tip. */
  nearBoat: boolean;
  /** At sea, inside an island's dock zone. */
  dock: { id: string; name: string } | null;
  /** At sea, close to the edge of the map. */
  seaHint: boolean;
  /** Camera mode; remembered in localStorage and kept while the 2D library is open. */
  viewMode: ViewMode;
  toggleViewMode: () => void;
  notice: string | null;
  /** Bumped whenever the player must be placed again; spawnKind says where. */
  spawnNonce: number;
  spawnKind: SpawnKind;
  setNearDoor: (v: boolean) => void;
  setNearBoat: (v: boolean) => void;
  setDock: (v: { id: string; name: string } | null) => void;
  setSeaHint: (v: boolean) => void;
  setNotice: (v: string | null) => void;
  enterLibrary: () => Promise<void>;
  exitLibrary: () => Promise<void>;
  /** From the boarding circle: fade to the sea. */
  setSail: () => Promise<boolean>;
  /** From a dock zone: fade to that island's pier. */
  dockAt: (islandId: string) => Promise<boolean>;
  /** Island panel: fade straight to an island's pier, no sailing. */
  travelTo: (islandId: string) => Promise<boolean>;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const fadeMs = () => (prefersReducedMotion() ? FADE_MS_REDUCED : FADE_MS);
const CLEAR = { nearDoor: false, nearBoat: false, dock: null, seaHint: false } as const;

export const useApp = create<AppState>((set, get) => {
  /** Fade out, run `swap` under black, wait for the new scene, fade back in. */
  async function sceneChange(event: ModeEvent, swap: () => Promise<boolean> | boolean, text: string): Promise<boolean> {
    const t = transition(get().mode, event);
    if (!t.ok) return false;
    set({ mode: 'transition', fading: true, ...CLEAR });
    await wait(fadeMs());
    let ok = false;
    try { ok = await swap(); } catch { ok = false; }
    if (!ok) { // could not switch: go back to where we were
      set({ mode: get().scene === 'sea' ? 'sea' : 'world', fading: false });
      return false;
    }
    const epoch = get().epoch + 1;
    set({ scene: t.scene, epoch, loaded: null, loading: text });
    await new Promise<void>((resolve) => {
      const token = `${t.scene}:${epoch}`;
      if (get().loaded === token) return resolve();
      const un = useApp.subscribe((s) => { if (s.loaded === token) { un(); resolve(); } });
    });
    set((s) => ({ mode: t.mode, fading: false, loading: null, spawnKind: t.spawn, spawnNonce: s.spawnNonce + 1 }));
    return true;
  }

  return {
    mode: 'world', scene: 'town', epoch: 0, loaded: null, loading: null, fading: false,
    nearDoor: false, nearBoat: false, dock: null, seaHint: false,
    viewMode: loadViewMode(),
    toggleViewMode: () => {
      const viewMode = nextViewMode(get().viewMode);
      saveViewMode(viewMode);
      set({ viewMode });
    },
    notice: null,
    spawnNonce: 0,
    spawnKind: 'start',
    setNearDoor: (nearDoor) => set({ nearDoor }),
    setNearBoat: (nearBoat) => set({ nearBoat }),
    setDock: (dock) => set({ dock }),
    setSeaHint: (seaHint) => set({ seaHint }),
    setNotice: (notice) => set({ notice }),

    async enterLibrary() {
      if (!transition(get().mode, 'enterLibrary').ok) return;
      set({ mode: 'transition', fading: true, ...CLEAR });
      await wait(fadeMs());
      set({ mode: 'library', fading: false });
    },

    async exitLibrary() {
      if (!transition(get().mode, 'exitLibrary').ok) return;
      set({ mode: 'transition', fading: true });
      await wait(fadeMs());
      set((s) => ({ mode: 'world', fading: false, nearDoor: false, spawnKind: 'exit', spawnNonce: s.spawnNonce + 1 }));
    },

    setSail: () => sceneChange('setSail', () => true, 'Setting sail\u2026'),

    dockAt: (islandId) => sceneChange('dock', async () => (await useIslands.getState().switchTo(islandId)).ok, 'Building the old town\u2026'),

    travelTo: (islandId) => sceneChange('fastTravel', async () => (await useIslands.getState().switchTo(islandId)).ok, 'Building the old town\u2026'),
  };
});
