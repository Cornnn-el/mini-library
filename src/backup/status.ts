import { useCallback, useEffect, useState } from 'react';
import { BACKUP } from '../config';
import { db } from '../db/db';
import { lastBackupLabel, reminderDue } from './health';

/** Is there anything worth backing up, and since when has it existed? (an empty first page does not count) */
export async function dataSummary(): Promise<{ worth: boolean; since?: number }> {
  const [pages, vocab, track, review, log, files] = await Promise.all([
    db.pages.toArray(), db.vocab.orderBy('createdAt').first(), db.tracks.orderBy('addedAt').first(),
    db.reviews.orderBy('ts').first(), db.studyLog.orderBy('date').first(), db.files.count(),
  ]);
  const used = pages.filter((p) => p.content.length > 0);
  const times = [
    ...used.map((p) => p.createdAt), vocab?.createdAt, track?.addedAt, review?.ts,
    log ? new Date(log.date + 'T00:00:00').getTime() : undefined,
  ].filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  const worth = times.length > 0 || files > 0;
  return { worth, since: times.length ? Math.min(...times) : worth ? Date.now() : undefined };
}

export interface BackupStatus { last?: number; due: boolean; label: string; refresh: () => void }

/** Last backup time and whether to show the small reminder on the Data button. */
export function useBackupStatus(): BackupStatus {
  const [s, setS] = useState<{ last?: number; due: boolean }>({ due: false });
  const refresh = useCallback(() => {
    void Promise.all([db.settings.get('main'), dataSummary()]).then(([row, d]) => {
      const last = row?.lastBackupAt;
      setS({ last, due: d.worth && reminderDue(Date.now(), last, d.since, BACKUP.reminderDays) });
    });
  }, []);
  useEffect(refresh, [refresh]);
  return { ...s, label: lastBackupLabel(Date.now(), s.last), refresh };
}

export interface StorageInfo { persisted: boolean | null; usage?: number; quota?: number }

export async function storageInfo(askPersist = false): Promise<StorageInfo> {
  const st = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!st) return { persisted: null };
  let persisted: boolean | null = null;
  try {
    persisted = (await st.persisted?.()) ?? null;
    if (askPersist && persisted === false && st.persist) persisted = await st.persist();
  } catch { /* unsupported */ }
  let usage: number | undefined, quota: number | undefined;
  try { ({ usage, quota } = (await st.estimate?.()) ?? {}); } catch { /* unsupported */ }
  return { persisted, usage, quota };
}

/** Ask the browser not to clear our data, once, after the first click or key press. */
export function persistOnFirstInteraction() {
  const st = navigator.storage;
  if (!st?.persist) return () => {};
  const go = () => { cleanup(); void st.persisted?.().then((p) => (p ? true : st.persist())).catch(() => {}); };
  const cleanup = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); };
  addEventListener('pointerdown', go, true);
  addEventListener('keydown', go, true);
  return cleanup;
}
