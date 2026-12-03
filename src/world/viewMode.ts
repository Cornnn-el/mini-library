import { prefersReducedMotion } from '../config';

export type ViewMode = 'third' | 'first';
/** localStorage only; backups export the database and never read this key. */
export const VIEW_MODE_KEY = 'mini-library.viewMode';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const browserStore = (): Store | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function loadViewMode(storage: Store | null = browserStore()): ViewMode {
  try { return storage?.getItem(VIEW_MODE_KEY) === 'first' ? 'first' : 'third'; } catch { return 'third'; }
}
export function saveViewMode(mode: ViewMode, storage: Store | null = browserStore()) {
  try { storage?.setItem(VIEW_MODE_KEY, mode); } catch { /* private window or blocked storage: the choice just is not remembered */ }
}
export const nextViewMode = (m: ViewMode): ViewMode => (m === 'third' ? 'first' : 'third');
export { prefersReducedMotion };
