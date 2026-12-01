import type { IslandRow } from '../db/db';

/** Fixed id of the first island, so a backup, a migrated database and a fresh install all agree on "the German island". */
export const DEFAULT_ISLAND_ID = 'island-german';

export function defaultGermanIsland(now = Date.now()): IslandRow {
  return {
    id: DEFAULT_ISLAND_ID, name: 'German', kind: 'language', languageCode: 'de', themeId: 'german', seed: 1,
    buildingName: 'Bibliothek', archived: false, order: 0, createdAt: now, updatedAt: now,
  };
}
