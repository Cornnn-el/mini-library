import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/db';
import { exportBackup } from '../backup/exporter';
import { parseBackup, runImport } from '../backup/importer';
import { TABLE_NAMES } from '../backup/format';
import { createIsland, ensureDefaultIsland, ensureSlots, listIslands, setArchived } from '../islands/repo';
import { DEFAULT_ISLAND_ID, defaultGermanIsland } from '../islands/model';

const wipe = () => Promise.all(TABLE_NAMES.map((t) => (db as any)[t].clear()));
const mk = (name: string) => createIsland({ name, kind: 'topic', themeId: 'japan', buildingName: 'B' });
beforeEach(async () => { await wipe(); });

describe('slots in the database', () => {
  it('German is slot 0 and new islands take the first free slot', async () => {
    await ensureDefaultIsland(); await ensureSlots();
    const a = await mk('A'), b = await mk('B');
    expect([(await listIslands())[0].slot, a.slot, b.slot]).toEqual([0, 1, 2]);
  });
  it('assigns slots lazily to rows saved before slots existed', async () => {
    await db.islands.bulkAdd([defaultGermanIsland(1), { ...defaultGermanIsland(1), id: 'x', name: 'X', order: 1 }, { ...defaultGermanIsland(1), id: 'y', name: 'Y', order: 2 }]);
    await db.islands.where('id').anyOf(DEFAULT_ISLAND_ID, 'x', 'y').modify((r: any) => { delete r.slot; });
    await ensureSlots();
    expect((await listIslands()).map((i) => i.slot)).toEqual([0, 1, 2]);
  });
  it('a ninth island is refused with a clear message', async () => {
    await ensureDefaultIsland(); await ensureSlots();
    for (let i = 0; i < 7; i++) await mk('I' + i);
    await expect(mk('one too many')).rejects.toThrow(/8 islands.*archive or delete/i);
    expect(await db.islands.count()).toBe(8);
  });
  it('archiving keeps the slot; with a full ring an archived island gives its slot to a new one and gets a new one back', async () => {
    await ensureDefaultIsland(); await ensureSlots();
    const made = [] as Awaited<ReturnType<typeof mk>>[];
    for (let i = 0; i < 7; i++) made.push(await mk('I' + i));
    await setArchived(made[2].id, true);
    expect((await db.islands.get(made[2].id))!.slot).toBe(made[2].slot);
    const n = await mk('New');
    expect(n.slot).toBe(made[2].slot);
    expect((await db.islands.get(made[2].id))!.slot).toBeUndefined();
    await expect(setArchived(made[2].id, false)).rejects.toThrow(/8 islands/i); // ring is full again
    await setArchived(made[3].id, true);
    await setArchived(made[2].id, false);
    expect((await db.islands.get(made[2].id))!.slot).toBe(made[3].slot);
  });
});

describe('backup import and slots', () => {
  const run = async (mode: 'merge' | 'replace') => runImport(await parseBackup(await exportBackup({ includeMusic: false })), mode);

  it('merge: an incoming island whose slot is taken by another island gets the first free slot', async () => {
    await ensureDefaultIsland(); await ensureSlots();
    const incoming = await mk('Incoming'); // slot 1 in the backup
    const blobSource = await exportBackup({ includeMusic: false });
    await wipe();
    await ensureDefaultIsland(); await ensureSlots();
    const local = await mk('Local'); // takes slot 1 here
    expect(local.slot).toBe(1);
    await runImport(await parseBackup(blobSource), 'merge');
    const all = await listIslands();
    const got = all.find((i) => i.id === incoming.id)!;
    expect(got.slot).toBe(2);
    expect(all.find((i) => i.id === local.id)!.slot).toBe(1);
    expect(new Set(all.map((i) => i.slot)).size).toBe(all.length);
  });
  it('merge: an island that already exists keeps the slot it has here', async () => {
    await ensureDefaultIsland(); await ensureSlots();
    const a = await mk('A');
    const blob = await exportBackup({ includeMusic: false });
    await db.islands.update(a.id, { slot: 6, updatedAt: 1 });
    await runImport(await parseBackup(blob), 'merge');
    expect((await db.islands.get(a.id))!.slot).toBe(6);
  });
  it('replace: islands from an old backup without slots are fixed on import', async () => {
    await ensureDefaultIsland(); await ensureSlots();
    await mk('A'); await mk('B');
    await db.islands.toCollection().modify((r: any) => { delete r.slot; });
    await run('replace');
    expect((await listIslands()).map((i) => i.slot)).toEqual([0, 1, 2]);
  });
});
