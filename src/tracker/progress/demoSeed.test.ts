import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/db';
import { seedProgressDemo } from './demoSeed';

describe('progress demo seed', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });

  it('creates one Demo island with words in every card state, suspended words, reviews and log', async () => {
    await seedProgressDemo();
    const demo = (await db.islands.toArray()).find((i) => i.name === 'Demo')!;
    expect(demo.languageCode).toBe('it');
    expect(await db.vocab.where('islandId').equals(demo.id).count()).toBeGreaterThanOrEqual(140);
    const cards = await db.cards.where('islandId').equals(demo.id).toArray();
    for (const s of ['new', 'learning', 'review', 'relearning'] as const) expect(cards.some((c) => c.state === s)).toBe(true);
    expect(cards.some((c) => c.suspended)).toBe(true);
    expect(await db.reviews.where('islandId').equals(demo.id).count()).toBeGreaterThan(500);
    expect(await db.studyLog.where('islandId').equals(demo.id).count()).toBeGreaterThan(10);
  });

  it('runs once and leaves other islands alone', async () => {
    await seedProgressDemo();
    const other = (await db.islands.toArray()).find((i) => i.name !== 'Demo')!;
    const before = await db.vocab.where('islandId').equals(other.id).count();
    await seedProgressDemo();
    expect((await db.islands.toArray()).filter((i) => i.name === 'Demo')).toHaveLength(1);
    expect(await db.vocab.where('islandId').equals(other.id).count()).toBe(before);
    expect(await db.reviews.where('islandId').equals(other.id).count()).toBe(0);
  });
});
