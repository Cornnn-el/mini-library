import { describe, expect, it } from 'vitest';
import type { PageRow } from '../db/db';
import { breadcrumb, buildTree, canMove, descendantIds, fileIdsOfPage, flattenTree, moveTargets, nextOrder, orphanedFileIds, planMove, planShift } from './tree';

let n = 0;
const pg = (id: string, parentId: string | null, order: number, extra: Partial<PageRow> = {}): PageRow =>
  ({ id, title: id.toUpperCase(), content: [], createdAt: ++n, updatedAt: n, islandId: 'i', parentId, order, ...extra });

// a
//  a1, a2 (a2a)
// b
const pages = [pg('b', null, 1), pg('a', null, 0), pg('a2', 'a', 1), pg('a1', 'a', 0), pg('a2a', 'a2', 0)];

describe('tree', () => {
  it('builds in order (siblings by order, then creation)', () => {
    const t = buildTree(pages);
    expect(t.map((x) => x.page.id)).toEqual(['a', 'b']);
    expect(t[0].children.map((x) => x.page.id)).toEqual(['a1', 'a2']);
    expect(t[0].children[1].children.map((x) => x.page.id)).toEqual(['a2a']);
  });
  it('a page whose parent is missing is shown at the top, never lost', () => {
    const t = buildTree([pg('x', 'ghost', 0), pg('y', null, 1)]);
    expect(t.map((x) => x.page.id)).toEqual(['x', 'y']);
  });
  it('pages that only point at each other (a loop) still show up', () => {
    const t = buildTree([pg('p', 'q', 0), pg('q', 'p', 0), pg('r', null, 1)]);
    const ids = flattenTree(t, new Set(['p', 'q'])).map((r) => r.page.id).sort();
    expect(ids).toEqual(['p', 'q', 'r']);
  });
  it('equal order falls back to creation time', () => {
    const t = buildTree([pg('late', null, 0), pg('early', null, 0, { createdAt: 0 })]);
    expect(t.map((x) => x.page.id)).toEqual(['early', 'late']);
  });
  it('flattens only expanded branches, with depth', () => {
    const rows = flattenTree(buildTree(pages), new Set(['a']));
    expect(rows.map((r) => [r.page.id, r.depth, r.hasChildren, r.expanded])).toEqual([
      ['a', 0, true, true], ['a1', 1, false, false], ['a2', 1, true, false], ['b', 0, false, false],
    ]);
    expect(flattenTree(buildTree(pages), new Set()).map((r) => r.page.id)).toEqual(['a', 'b']);
  });
  it('descendants and breadcrumb', () => {
    expect([...descendantIds(pages, 'a')].sort()).toEqual(['a1', 'a2', 'a2a']);
    expect(descendantIds(pages, 'b').size).toBe(0);
    expect(breadcrumb(pages, 'a2a').map((p) => p.id)).toEqual(['a', 'a2', 'a2a']);
    expect(breadcrumb(pages, 'b').map((p) => p.id)).toEqual(['b']);
    expect(breadcrumb(pages, 'nope')).toEqual([]);
  });
  it('breadcrumb survives a corrupted loop', () => {
    const loop = [pg('x', 'y', 0), pg('y', 'x', 0)];
    expect(breadcrumb(loop, 'x').length).toBeLessThanOrEqual(2);
    expect(descendantIds(loop, 'x').size).toBeLessThanOrEqual(2);
  });
  it('prevents moving a page under itself or its own descendant', () => {
    expect(canMove(pages, 'a', 'a')).toBe(false);
    expect(canMove(pages, 'a', 'a2a')).toBe(false);
    expect(canMove(pages, 'a', 'b')).toBe(true);
    expect(canMove(pages, 'a2a', null)).toBe(true);
    expect(canMove(pages, 'a', null)).toBe(true);
  });
  it('move targets exclude the page and its subtree and include "top level"', () => {
    const t = moveTargets(pages, 'a2');
    expect(t.map((x) => x.id)).toEqual([null, 'a', 'a1', 'b']);
    expect(t.find((x) => x.id === 'a1')!.depth).toBe(1);
  });
  it('nextOrder is the end of the level', () => {
    expect(nextOrder(pages, null)).toBe(2);
    expect(nextOrder(pages, 'a')).toBe(2);
    expect(nextOrder(pages, 'a1')).toBe(0);
  });
  it('planMove to another parent renumbers both levels and appends by default', () => {
    const ch = planMove(pages, 'a1', 'b');
    const by = Object.fromEntries(ch.map((c) => [c.id, c]));
    expect(by.a1).toEqual({ id: 'a1', parentId: 'b', order: 0 });
    expect(by.a2).toEqual({ id: 'a2', parentId: 'a', order: 0 }); // closed the gap
  });
  it('planMove to a position inserts and shifts later siblings', () => {
    const ch = planMove(pages, 'b', null, 0);
    expect(Object.fromEntries(ch.map((c) => [c.id, c.order]))).toEqual({ b: 0, a: 1 });
  });
  it('planMove refuses a cycle', () => {
    expect(() => planMove(pages, 'a', 'a2a')).toThrow(/own subpage/i);
  });
  it('planShift moves a page up or down among its siblings, nothing at the ends', () => {
    expect(Object.fromEntries(planShift(pages, 'a2', -1).map((c) => [c.id, c.order]))).toEqual({ a2: 0, a1: 1 });
    expect(planShift(pages, 'a1', -1)).toEqual([]);
    expect(planShift(pages, 'a2', 1)).toEqual([]);
    expect(Object.fromEntries(planShift(pages, 'a', 1).map((c) => [c.id, c.order]))).toEqual({ a: 1, b: 0 });
  });
  it('finds the file ids a page uses (images and files in content, cover)', () => {
    const p = pg('f', null, 0, {
      coverFileId: 'cov',
      content: [
        { type: 'image', props: { url: 'dexie:img1' }, children: [] },
        { type: 'paragraph', content: [{ type: 'text', text: 'x' }], children: [{ type: 'file', props: { url: 'dexie:file2', name: 'a' } }] },
        { type: 'image', props: { url: 'https://example.com/x.png' } },
      ],
    });
    expect(fileIdsOfPage(p).sort()).toEqual(['cov', 'file2', 'img1']);
  });
  it('orphaned files: only files no remaining page or word uses', () => {
    const del = pg('d', null, 0, { content: [{ type: 'image', props: { url: 'dexie:shared' } }, { type: 'image', props: { url: 'dexie:only' } }], coverFileId: 'cover-only' });
    const keep = pg('k', null, 1, { content: [{ type: 'image', props: { url: 'dexie:shared' } }] });
    const out = orphanedFileIds([del, keep], new Set(['d']), new Set(['cover-only']));
    expect(out).toEqual(['only']);
  });
});
