/** Insert text at a caret or over a selection. Pure, so it can be tested without a DOM. */
export function insertText(value: string, start: number, end: number, text: string) {
  return { value: value.slice(0, start) + text + value.slice(end), caret: start + text.length };
}

const ALT: Record<string, [string, string]> = {
  KeyA: ['ä', 'Ä'], KeyO: ['ö', 'Ö'], KeyU: ['ü', 'Ü'], KeyS: ['ß', 'ß'],
};

/** Alt + a/o/u/s gives ä/ö/ü/ß; add Shift for capitals. Uses key codes so it also works on Mac. */
export const altChar = (code: string, shift: boolean) => ALT[code]?.[shift ? 1 : 0] ?? null;

export const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'] as const;
