import { create } from 'zustand';
import { loadPref, nextToggle, resolveTheme, savePref, type Resolved, type ThemePref } from './themePref';

const query = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);
const systemDark = () => query()?.matches ?? false;

function apply(resolved: Resolved) {
  if (typeof document !== 'undefined') document.documentElement.dataset.theme = resolved;
}

interface ThemeState { pref: ThemePref; resolved: Resolved; setPref: (p: ThemePref) => void; toggle: () => void }

/** Library colors: Light, Night or System. The choice lives in localStorage (this device only, never in a backup). */
export const useTheme = create<ThemeState>((set, get) => {
  const pref = loadPref();
  const resolved = resolveTheme(pref, systemDark());
  apply(resolved);
  // Follow the operating system while the preference is System.
  query()?.addEventListener('change', () => {
    const r = resolveTheme(get().pref, systemDark());
    apply(r); set({ resolved: r });
  });
  return {
    pref, resolved,
    setPref(p) { savePref(p); const r = resolveTheme(p, systemDark()); apply(r); set({ pref: p, resolved: r }); },
    toggle() { get().setPref(nextToggle(get().pref, systemDark())); },
  };
});
