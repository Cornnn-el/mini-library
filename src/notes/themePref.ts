export type ThemePref = 'light' | 'night' | 'system';
export type Resolved = 'light' | 'night';
/** localStorage key. The same name is read by the inline script in index.html, so the page never flashes the wrong theme. */
export const THEME_KEY = 'ml:theme';

interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void }

export const parsePref = (raw: unknown): ThemePref => (raw === 'light' || raw === 'night' ? raw : 'system');
export const resolveTheme = (pref: ThemePref, systemDark: boolean): Resolved => (pref === 'system' ? (systemDark ? 'night' : 'light') : pref);
/** The sun/moon button: flip the theme that is on screen now. */
export const nextToggle = (pref: ThemePref, systemDark: boolean): ThemePref => (resolveTheme(pref, systemDark) === 'night' ? 'light' : 'night');

export function loadPref(s: Store | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): ThemePref {
  try { return parsePref(s?.getItem(THEME_KEY)); } catch { return 'system'; }
}
export function savePref(pref: ThemePref, s: Store | undefined = typeof localStorage === 'undefined' ? undefined : localStorage) {
  try { s?.setItem(THEME_KEY, pref); } catch { /* storage unavailable: the choice lasts until reload */ }
}
