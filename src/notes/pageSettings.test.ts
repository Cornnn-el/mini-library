import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db, newPage } from '../db/db';
import { DEFAULT_SETTINGS, settingsOf, settingsPatch } from './pageSettings';

describe('page settings', () => {
  it('a page without the optional fields gets the defaults', () => {
    const p = newPage('i', 'T');
    expect(settingsOf(p)).toEqual({ fontStyle: 'default', smallText: false, fullWidth: false, toc: false });
    expect(settingsOf(p)).toEqual(DEFAULT_SETTINGS);
  });
  it('reads stored values and ignores junk from an old or edited backup', () => {
    expect(settingsOf({ fontStyle: 'serif', smallText: true, fullWidth: true, toc: true })).toEqual({ fontStyle: 'serif', smallText: true, fullWidth: true, toc: true });
    expect(settingsOf({ fontStyle: 'comic' as never, smallText: 'yes' as never })).toEqual(DEFAULT_SETTINGS);
  });
  it('the patch stores only what differs from the defaults', () => {
    expect(settingsPatch({ fontStyle: 'mono' })).toEqual({ fontStyle: 'mono' });
    expect(settingsPatch({ fontStyle: 'default' })).toEqual({ fontStyle: undefined });
    expect(settingsPatch({ toc: false })).toEqual({ toc: undefined });
    expect(settingsPatch({ smallText: true })).toEqual({ smallText: true });
  });
  it('writing and resetting through Dexie leaves no stray fields', async () => {
    const p = newPage('i', 'T');
    await db.pages.add(p);
    await db.pages.update(p.id, settingsPatch({ fullWidth: true, fontStyle: 'serif' }));
    expect(settingsOf((await db.pages.get(p.id))!)).toMatchObject({ fullWidth: true, fontStyle: 'serif' });
    await db.pages.update(p.id, settingsPatch({ fullWidth: false, fontStyle: 'default' }));
    const row = (await db.pages.get(p.id))! as unknown as Record<string, unknown>;
    expect('fullWidth' in row).toBe(false);
    expect('fontStyle' in row).toBe(false);
  });
});
