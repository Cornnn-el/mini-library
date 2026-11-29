/** Save a Blob as a file: Blob URL + <a download>. */
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

interface SaveHandle { createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }
type Picker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<SaveHandle>;

export const canPickFolder = () => typeof (window as unknown as { showSaveFilePicker?: Picker }).showSaveFilePicker === 'function';

/** File System Access API (optional). Must run inside a click. Resolves null if the person closes the picker. */
export async function pickSaveTarget(name: string): Promise<SaveHandle | null> {
  try {
    return await (window as unknown as { showSaveFilePicker: Picker }).showSaveFilePicker({ suggestedName: name, types: [{ description: 'Zip file', accept: { 'application/zip': ['.zip'] } }] });
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') return null;
    throw e;
  }
}

export async function writeToHandle(h: SaveHandle, blob: Blob) {
  const w = await h.createWritable();
  await w.write(blob);
  await w.close();
}
