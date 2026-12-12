// One import per icon so the list of names is typed. To swap the set later, replace the files in ./svg
// (keep the file names) or change the imports below; nothing else in the app refers to the files.
import book from './svg/book.svg?raw';
import check from './svg/check.svg?raw';
import chevronDown from './svg/chevron-down.svg?raw';
import chevronLeft from './svg/chevron-left.svg?raw';
import chevronRight from './svg/chevron-right.svg?raw';
import chevronUp from './svg/chevron-up.svg?raw';
import close from './svg/close.svg?raw';
import copy from './svg/copy.svg?raw';
import download from './svg/download.svg?raw';
import edit from './svg/edit.svg?raw';
import example from './svg/example.svg?raw';
import info from './svg/info.svg?raw';
import link from './svg/link.svg?raw';
import monitor from './svg/monitor.svg?raw';
import moon from './svg/moon.svg?raw';
import more from './svg/more.svg?raw';
import move from './svg/move.svg?raw';
import page from './svg/page.svg?raw';
import plus from './svg/plus.svg?raw';
import rule from './svg/rule.svg?raw';
import search from './svg/search.svg?raw';
import settings from './svg/settings.svg?raw';
import sun from './svg/sun.svg?raw';
import tip from './svg/tip.svg?raw';
import trash from './svg/trash.svg?raw';
import upload from './svg/upload.svg?raw';
import warning from './svg/warning.svg?raw';

const SOURCES = {
  book, check, 'chevron-down': chevronDown, 'chevron-left': chevronLeft, 'chevron-right': chevronRight, 'chevron-up': chevronUp,
  close, copy, download, edit, example, info, link, monitor, moon, more, move, page, plus, rule, search, settings, sun, tip, trash, upload, warning,
} as const;

export type IconName = keyof typeof SOURCES;
export const ICON_NAMES = Object.keys(SOURCES) as IconName[];

export const VIEWBOX = 24;

/**
 * Turn a source SVG into the markup that goes inside our own <svg viewBox="0 0 24 24">:
 * fixed colours become currentColor (fill="none" stays), stroke width and caps are kept, and a source
 * with another viewBox is scaled to 24 so every icon sits on the same grid.
 */
export function normalizeSvg(src: string): string {
  const open = src.match(/<svg\b[^>]*>/i)?.[0] ?? '';
  const inner = src.slice(src.indexOf(open) + open.length, src.lastIndexOf('</svg>')).trim()
    .replace(/\b(stroke|fill)="(?!none"|currentColor")[^"]*"/gi, '$1="currentColor"')
    .replace(/\b(stroke|fill)\s*:\s*(?!none|currentColor)[^;"]+/gi, '$1:currentColor')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  const vb = open.match(/viewBox="([\d.\s-]+)"/i)?.[1].trim().split(/\s+/).map(Number);
  const size = vb && vb[2] > 0 ? vb[2] : VIEWBOX;
  return size === VIEWBOX ? inner : `<g transform="scale(${VIEWBOX / size})">${inner}</g>`;
}

const cache = new Map<IconName, string>();
export function iconMarkup(name: IconName): string {
  let m = cache.get(name);
  if (m === undefined) { m = normalizeSvg(SOURCES[name]); cache.set(name, m); }
  return m;
}
