import { db } from './db';

const PREFIX = 'dexie:';
const urls = new Map<string, string>();

/** BlockNote uploadFile: store the Blob, return a stable reference. */
export async function saveFile(file: File): Promise<string> {
  const id = crypto.randomUUID();
  await db.files.add({ id, name: file.name, type: file.type, blob: file });
  return PREFIX + id;
}

/** BlockNote resolveFileUrl: turn a stored reference into an object URL. */
export async function resolveFileUrl(ref: string): Promise<string> {
  if (!ref.startsWith(PREFIX)) return ref; // external URL, leave alone
  const cached = urls.get(ref);
  if (cached) return cached;
  const row = await db.files.get(ref.slice(PREFIX.length));
  if (!row) return ref;
  const url = URL.createObjectURL(row.blob);
  urls.set(ref, url);
  return url;
}

export function revokeFileUrls() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
}

/** Store a Blob and return its raw id (used by vocab attachments). */
export async function saveFileId(file: File): Promise<string> {
  const id = crypto.randomUUID();
  await db.files.add({ id, name: file.name, type: file.type, blob: file });
  return id;
}

export const getFile = (id: string) => db.files.get(id);
export const deleteFileIds = (ids: (string | undefined)[]) => db.files.bulkDelete(ids.filter((x): x is string => !!x));
