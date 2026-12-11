import type { PageRow } from '../db/db';

export type FontStyle = 'default' | 'serif' | 'mono';
export interface PageSettings { fontStyle: FontStyle; smallText: boolean; fullWidth: boolean; toc: boolean }
export const DEFAULT_SETTINGS: PageSettings = { fontStyle: 'default', smallText: false, fullWidth: false, toc: false };

/** The page's look. Missing or invalid fields (older pages, edited backups) fall back to the defaults. */
export function settingsOf(p: Partial<Pick<PageRow, 'fontStyle' | 'smallText' | 'fullWidth' | 'toc'>>): PageSettings {
  return {
    fontStyle: p.fontStyle === 'serif' || p.fontStyle === 'mono' ? p.fontStyle : 'default',
    smallText: p.smallText === true,
    fullWidth: p.fullWidth === true,
    toc: p.toc === true,
  };
}

/** Fields for db.pages.update(). A value equal to the default is written as undefined, which Dexie removes, so rows stay small. */
export function settingsPatch(change: Partial<PageSettings>): Partial<PageRow> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(change) as [keyof PageSettings, PageSettings[keyof PageSettings]][]) out[k] = v === DEFAULT_SETTINGS[k] ? undefined : v;
  return out as Partial<PageRow>;
}
