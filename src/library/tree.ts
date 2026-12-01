import type { PageRow } from '../db/db';

export interface TreeNode { page: PageRow; children: TreeNode[] }
export interface FlatRow { page: PageRow; depth: number; hasChildren: boolean; expanded: boolean }

const bySiblingOrder = (a: PageRow, b: PageRow) => a.order - b.order || a.createdAt - b.createdAt;

/** Group pages by parent. A page whose parent is missing is treated as top level so nothing is ever hidden. */
function childrenMap(pages: PageRow[]) {
  const ids = new Set(pages.map((p) => p.id));
  const map = new Map<string | null, PageRow[]>();
  for (const p of pages) {
    const key = p.parentId && ids.has(p.parentId) && p.parentId !== p.id ? p.parentId : null;
    const list = map.get(key);
    if (list) list.push(p); else map.set(key, [p]);
  }
  map.forEach((l) => l.sort(bySiblingOrder));
  return map;
}

export function buildTree(pages: PageRow[]): TreeNode[] {
  const map = childrenMap(pages);
  const seen = new Set<string>();
  const make = (p: PageRow): TreeNode => {
    seen.add(p.id);
    return { page: p, children: (map.get(p.id) ?? []).filter((c) => !seen.has(c.id)).map(make) };
  };
  const roots = (map.get(null) ?? []).map(make);
  // Pages that only point at each other (a corrupted loop) are unreachable from the top: show them as roots.
  for (const p of [...pages].sort(bySiblingOrder)) if (!seen.has(p.id)) roots.push(make(p));
  return roots;
}

export function flattenTree(nodes: TreeNode[], expanded: ReadonlySet<string>, depth = 0): FlatRow[] {
  return nodes.flatMap((n) => {
    const open = expanded.has(n.page.id) && n.children.length > 0;
    return [{ page: n.page, depth, hasChildren: n.children.length > 0, expanded: open }, ...(open ? flattenTree(n.children, expanded, depth + 1) : [])];
  });
}

/** Ids of every page below `id` (not including it). Safe on corrupted loops. */
export function descendantIds(pages: PageRow[], id: string): Set<string> {
  const map = childrenMap(pages);
  const out = new Set<string>();
  const walk = (pid: string) => { for (const c of map.get(pid) ?? []) if (!out.has(c.id) && c.id !== id) { out.add(c.id); walk(c.id); } };
  walk(id);
  return out;
}

/** Root-to-page chain. Empty if the page is unknown. */
export function breadcrumb(pages: PageRow[], id: string): PageRow[] {
  const byId = new Map(pages.map((p) => [p.id, p]));
  const chain: PageRow[] = [];
  const seen = new Set<string>();
  let cur = byId.get(id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return chain;
}

/** A page cannot go under itself or under one of its own subpages. */
export function canMove(pages: PageRow[], id: string, newParentId: string | null): boolean {
  if (newParentId === null) return true;
  if (newParentId === id) return false;
  return !descendantIds(pages, id).has(newParentId);
}

/** Where a page can be moved to: top level first, then every page outside its own subtree, indented. */
export function moveTargets(pages: PageRow[], id: string): { id: string | null; depth: number; page?: PageRow }[] {
  const blocked = descendantIds(pages, id);
  blocked.add(id);
  const rows = flattenTree(buildTree(pages), new Set(pages.map((p) => p.id)));
  return [{ id: null, depth: 0 }, ...rows.filter((r) => !blocked.has(r.page.id)).map((r) => ({ id: r.page.id as string | null, depth: r.depth, page: r.page }))];
}

const siblings = (pages: PageRow[], parentId: string | null) => (childrenMap(pages).get(parentId) ?? []);

/** Order value for a new page at the end of a level. */
export const nextOrder = (pages: PageRow[], parentId: string | null) => siblings(pages, parentId).length;

export interface OrderChange { id: string; parentId: string | null; order: number }

/** Move a page under `parentId`, at `index` (default: the end). Returns only the rows that change. */
export function planMove(pages: PageRow[], id: string, parentId: string | null, index?: number): OrderChange[] {
  if (!canMove(pages, id, parentId)) throw new Error('A page cannot become its own subpage.');
  const page = pages.find((p) => p.id === id);
  if (!page) return [];
  const oldParent = siblings(pages, page.parentId ?? null).some((p) => p.id === id) ? page.parentId : null;
  const target = siblings(pages, parentId).filter((p) => p.id !== id);
  const at = index === undefined ? target.length : Math.max(0, Math.min(index, target.length));
  target.splice(at, 0, page);
  const changes: OrderChange[] = [];
  const apply = (list: PageRow[], pid: string | null) => list.forEach((p, i) => {
    if (p.id === id ? (p.parentId !== pid || p.order !== i) : p.order !== i || (p.parentId ?? null) !== pid) changes.push({ id: p.id, parentId: pid, order: i });
  });
  apply(target, parentId);
  if ((oldParent ?? null) !== parentId) apply(siblings(pages, oldParent ?? null).filter((p) => p.id !== id), oldParent ?? null);
  return changes;
}

/** Swap with the neighbour above (-1) or below (+1). Nothing at the ends. */
export function planShift(pages: PageRow[], id: string, dir: -1 | 1): OrderChange[] {
  const page = pages.find((p) => p.id === id);
  if (!page) return [];
  const list = siblings(pages, page.parentId && pages.some((p) => p.id === page.parentId) ? page.parentId : null);
  const i = list.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [];
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  const pid = list[0].parentId && pages.some((p) => p.id === list[0].parentId) ? list[0].parentId : null;
  return next.flatMap((p, k) => (p.order !== k || (p.parentId ?? null) !== pid ? [{ id: p.id, parentId: pid, order: k }] : []));
}

/** File ids a page uses: images and files inside the note (url "dexie:<id>") and the cover. */
export function fileIdsOfPage(p: Pick<PageRow, 'content' | 'coverFileId'>): string[] {
  const ids = new Set<string>();
  if (p.coverFileId) ids.add(p.coverFileId);
  const walk = (x: unknown) => {
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (x && typeof x === 'object') {
      const o = x as Record<string, unknown>;
      const url = (o.props as { url?: unknown } | undefined)?.url;
      if (typeof url === 'string' && url.startsWith('dexie:')) ids.add(url.slice(6));
      Object.values(o).forEach(walk);
    }
  };
  walk(p.content);
  return [...ids];
}

/**
 * Files that only the deleted pages used. `alsoUsed` are ids other things keep (vocabulary audio and pictures,
 * or files of pages in other islands).
 */
export function orphanedFileIds(pages: PageRow[], deleted: ReadonlySet<string>, alsoUsed: ReadonlySet<string> = new Set()): string[] {
  const kept = new Set(alsoUsed);
  pages.filter((p) => !deleted.has(p.id)).forEach((p) => fileIdsOfPage(p).forEach((f) => kept.add(f)));
  const out = new Set<string>();
  pages.filter((p) => deleted.has(p.id)).forEach((p) => fileIdsOfPage(p).forEach((f) => { if (!kept.has(f)) out.add(f); }));
  return [...out];
}
