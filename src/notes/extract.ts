// Pure helpers that read BlockNote document JSON. No editor, no DOM, so they are cheap to test and to run in the search index.

export type ChipRef = { pageId: string } | { wordId: string };

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => !!x && typeof x === 'object';

/** Inline items of a block: a plain array, or the cells of a table. */
function inlineGroups(content: unknown): unknown[][] {
  if (Array.isArray(content)) return [content];
  if (isObj(content) && content.type === 'tableContent' && Array.isArray(content.rows)) {
    return (content.rows as unknown[]).flatMap((row) => (isObj(row) && Array.isArray(row.cells) ? (row.cells as unknown[]) : []))
      .map((cell) => (Array.isArray(cell) ? cell : isObj(cell) && Array.isArray(cell.content) ? cell.content : []));
  }
  return [];
}

function chipOf(item: Json): ChipRef | null {
  const p = isObj(item.props) ? item.props : {};
  if (item.type === 'pageLink' && typeof p.pageId === 'string') return { pageId: p.pageId };
  if (item.type === 'wordLink' && typeof p.wordId === 'string') return { wordId: p.wordId };
  return null;
}

function inlineText(items: unknown[], chipText?: (c: ChipRef) => string): string {
  let out = '';
  for (const it of items) {
    if (!isObj(it)) continue;
    if (typeof it.text === 'string') out += it.text;
    else if (Array.isArray(it.content)) out += inlineText(it.content, chipText);
    else { const c = chipOf(it); if (c && chipText) out += chipText(c); }
  }
  return out;
}

function eachBlock(blocks: unknown, visit: (b: Json) => void) {
  if (!Array.isArray(blocks)) return;
  for (const b of blocks) {
    if (!isObj(b)) continue;
    visit(b);
    eachBlock(b.children, visit);
  }
}

/** Text of a page, one line per block (table rows: cells joined by a space). Chips are written by `chipText`, skipped without it. */
export function plainText(blocks: unknown[], chipText?: (c: ChipRef) => string): string {
  const lines: string[] = [];
  eachBlock(blocks, (b) => {
    if (isObj(b.content) && (b.content as Json).type === 'tableContent') {
      for (const row of ((b.content as Json).rows as unknown[]) ?? []) {
        const cells = isObj(row) && Array.isArray(row.cells) ? (row.cells as unknown[]) : [];
        const text = cells.map((c) => inlineText(Array.isArray(c) ? c : isObj(c) && Array.isArray(c.content) ? c.content : [], chipText)).join(' ').trim();
        if (text) lines.push(text);
      }
      return;
    }
    const text = inlineGroups(b.content).map((g) => inlineText(g, chipText)).join(' ');
    if (text) lines.push(text);
  });
  return lines.join('\n');
}

/** Ids of the pages and words a document links to, each once, in reading order. */
export function linkTargets(blocks: unknown[]): { pages: string[]; words: string[] } {
  const pages = new Set<string>(), words = new Set<string>();
  const scan = (items: unknown[]) => {
    for (const it of items) {
      if (!isObj(it)) continue;
      if (Array.isArray(it.content)) scan(it.content);
      const c = chipOf(it);
      if (c) { if ('pageId' in c) pages.add(c.pageId); else words.add(c.wordId); }
    }
  };
  eachBlock(blocks, (b) => inlineGroups(b.content).forEach(scan));
  return { pages: [...pages], words: [...words] };
}

export interface Heading { id: string; level: 1 | 2 | 3; text: string }

/** Headings of levels 1-3 (toggle headings too) for the table of contents. */
export function headingsOf(blocks: unknown[]): Heading[] {
  const out: Heading[] = [];
  eachBlock(blocks, (b) => {
    const level = isObj(b.props) ? (b.props as Json).level : undefined;
    if (b.type !== 'heading' || typeof b.id !== 'string' || (level !== 1 && level !== 2 && level !== 3)) return;
    const text = inlineGroups(b.content).map((g) => inlineText(g)).join('').trim();
    if (text) out.push({ id: b.id, level, text });
  });
  return out;
}
