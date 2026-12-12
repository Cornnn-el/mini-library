import { Icon } from '../icons/Icon';
import { PageGlyph } from '../notes/PageGlyph';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PageRow } from '../db/db';
import { ConfirmDialog, Dialog } from '../tracker/shared/Dialog';
import { useEscLayer } from '../tracker/shared/useEscLayer';
import '../tracker/shared/shared.css';
import { EmojiPicker } from './EmojiPicker';
import { buildTree, descendantIds, flattenTree, moveTargets, type FlatRow } from './tree';

const SPINES = ['var(--brick)', 'var(--teal)', 'var(--ink)', 'var(--ochre)'];

interface Props {
  pages: PageRow[];
  currentId: string | null;
  expanded: ReadonlySet<string>;
  open: boolean; // drawer state on narrow screens
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onCreate: (parentId: string | null) => void;
  onRename: (id: string, title: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, parentId: string | null) => void;
  onShift: (id: string, dir: -1 | 1) => void;
  onIcon: (id: string, emoji: string) => void;
}

type Modal = { kind: 'move' | 'icon' | 'delete'; id: string } | null;

/** Page tree. Every action is a button, so it works with the keyboard alone (no drag and drop). */
export function Sidebar(p: Props) {
  const rows = useMemo(() => flattenTree(buildTree(p.pages), p.expanded), [p.pages, p.expanded]);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [editing, setEditing] = useState<string | null>(null);
  useEscLayer(editing !== null, () => setEditing(null));

  const target = modal ? p.pages.find((x) => x.id === modal.id) : undefined;

  return (
    <aside className={'lib-side' + (p.open ? ' open' : '')}>
      <h2>Pages</h2>
      <ul className="shelf tree" aria-label="Pages">
        {rows.map((r, i) => (
          <Row key={r.page.id} row={r} color={SPINES[r.depth % SPINES.length]} current={r.page.id === p.currentId} editing={editing === r.page.id}
            onSelect={() => p.onSelect(r.page.id)} onToggle={() => p.onToggle(r.page.id)}
            onRename={(t) => p.onRename(r.page.id, t)} onDoneEditing={() => setEditing(null)}
            onMenu={(el) => { const b = el.getBoundingClientRect(); setMenu({ id: r.page.id, x: b.right, y: b.bottom }); }}
            menuOpen={menu?.id === r.page.id} index={i} />
        ))}
      </ul>
      <button className="new-page" onClick={() => p.onCreate(null)}><Icon name="plus" />New page</button>

      {menu && createPortal(
        <RowMenu pages={p.pages} id={menu.id} x={menu.x} y={menu.y} onClose={() => setMenu(null)}
          onRename={() => setEditing(menu.id)} onAddSub={() => p.onCreate(menu.id)}
          onShift={(d) => p.onShift(menu.id, d)} onModal={(kind) => setModal({ kind, id: menu.id })} />,
        document.body)}

      {modal?.kind === 'move' && target && createPortal(
        <MoveDialog pages={p.pages} page={target} onClose={() => setModal(null)} onPick={(pid) => { p.onMove(target.id, pid); setModal(null); }} />, document.body)}
      {modal?.kind === 'icon' && target && createPortal(
        <EmojiPicker current={target.icon} onPick={(e) => p.onIcon(target.id, e)} onClose={() => setModal(null)} />, document.body)}
      {modal?.kind === 'delete' && target && createPortal(
        <DeleteDialog pages={p.pages} page={target} onCancel={() => setModal(null)} onConfirm={() => { p.onRemove(target.id); setModal(null); }} />, document.body)}
    </aside>
  );
}

function Row({ row, color, current, editing, menuOpen, onSelect, onToggle, onRename, onDoneEditing, onMenu, index }: {
  row: FlatRow; color: string; current: boolean; editing: boolean; menuOpen: boolean; index: number;
  onSelect: () => void; onToggle: () => void; onRename: (t: string) => void; onDoneEditing: () => void; onMenu: (el: HTMLElement) => void;
}) {
  const { page, depth, hasChildren, expanded } = row;
  const name = page.title || 'Untitled';
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) { input.current?.focus(); input.current?.select(); } }, [editing]);
  return (
    <li className={'spine node' + (current ? ' cur' : '')} style={{ ['--spine' as string]: color, ['--depth' as string]: depth }} data-depth={depth} data-index={index}>
      {hasChildren
        ? <button type="button" className="twisty" aria-expanded={expanded} aria-label={`${expanded ? 'Collapse' : 'Expand'} ${name}`} onClick={onToggle}><Icon name={expanded ? 'chevron-down' : 'chevron-right'} /></button>
        : <span className="twisty none" aria-hidden="true" />}
      {editing ? (
        <input ref={input} className="node-edit" value={page.title} aria-label={`Rename ${name}`} placeholder="Untitled"
          onChange={(e) => onRename(e.target.value)} onBlur={onDoneEditing}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') onDoneEditing(); }} />
      ) : (
        <button className="spine-open" onClick={onSelect} aria-current={current ? 'page' : undefined}>
          <span className="node-icon"><PageGlyph icon={page.icon} /></span>{name}
        </button>
      )}
      <button type="button" className={'node-menu' + (menuOpen ? ' on' : '')} aria-label={`Actions for ${name}`} aria-haspopup="menu" aria-expanded={menuOpen}
        onClick={(e) => onMenu(e.currentTarget)}><Icon name="more" size={18} /></button>
    </li>
  );
}

function RowMenu({ pages, id, x, y, onClose, onRename, onAddSub, onShift, onModal }: {
  pages: PageRow[]; id: string; x: number; y: number; onClose: () => void;
  onRename: () => void; onAddSub: () => void; onShift: (d: -1 | 1) => void; onModal: (k: 'move' | 'icon' | 'delete') => void;
}) {
  useEscLayer(true, onClose);
  const box = useRef<HTMLDivElement>(null);
  const page = pages.find((p) => p.id === id);
  const sibs = useMemo(() => {
    const pid = page?.parentId && pages.some((q) => q.id === page.parentId) ? page.parentId : null;
    return pages.filter((q) => (q.parentId && pages.some((z) => z.id === q.parentId) ? q.parentId : null) === pid)
      .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  }, [pages, page]);
  const i = sibs.findIndex((q) => q.id === id);

  useEffect(() => { box.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus(); }, []);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    addEventListener('mousedown', away);
    return () => removeEventListener('mousedown', away);
  }, [onClose]);

  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Tab') { onClose(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...box.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  };
  const act = (fn: () => void) => () => { onClose(); fn(); };
  const left = Math.max(8, Math.min(x - 190, innerWidth - 198)), top = Math.min(y + 4, innerHeight - 290);

  if (!page) return null;
  return (
    <div className="row-menu" role="menu" aria-label={`Actions for ${page.title || 'Untitled'}`} ref={box} style={{ left, top }} onKeyDown={key}>
      <button role="menuitem" type="button" onClick={act(onRename)}><Icon name="edit" />Rename</button>
      <button role="menuitem" type="button" onClick={act(onAddSub)}><Icon name="plus" />Add subpage</button>
      <button role="menuitem" type="button" disabled={i <= 0} onClick={act(() => onShift(-1))}><Icon name="chevron-up" />Move up</button>
      <button role="menuitem" type="button" disabled={i < 0 || i >= sibs.length - 1} onClick={act(() => onShift(1))}><Icon name="chevron-down" />Move down</button>
      <button role="menuitem" type="button" onClick={act(() => onModal('move'))}><Icon name="move" />Move to…</button>
      <button role="menuitem" type="button" onClick={act(() => onModal('icon'))}><Icon name="page" />Change icon</button>
      <button role="menuitem" type="button" className="danger" onClick={act(() => onModal('delete'))}><Icon name="trash" />Delete</button>
    </div>
  );
}

function MoveDialog({ pages, page, onClose, onPick }: { pages: PageRow[]; page: PageRow; onClose: () => void; onPick: (parentId: string | null) => void }) {
  const targets = useMemo(() => moveTargets(pages, page.id), [pages, page.id]);
  const parent = page.parentId && pages.some((q) => q.id === page.parentId) ? page.parentId : null;
  return (
    <Dialog variant="small" title={`Move “${page.title || 'Untitled'}”`} onClose={onClose}>
      <p className="help">Pick the page it should go under. Its own subpages are not listed, so it cannot end up inside itself.</p>
      <ul className="mv-list">
        {targets.map((t) => (
          <li key={t.id ?? 'top'} style={{ paddingLeft: t.depth * 16 }}>
            <button type="button" className={'mv' + (t.id === parent ? ' on' : '')} disabled={t.id === parent} onClick={() => onPick(t.id)}>
              {t.id === null ? 'Top level' : <><PageGlyph icon={t.page?.icon} /> {t.page?.title || 'Untitled'}</>}{t.id === parent ? ' (current)' : ''}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

function DeleteDialog({ pages, page, onCancel, onConfirm }: { pages: PageRow[]; page: PageRow; onCancel: () => void; onConfirm: () => void }) {
  const subs = useMemo(() => descendantIds(pages, page.id).size, [pages, page.id]);
  const name = page.title || 'Untitled';
  return (
    <ConfirmDialog title="Delete page" confirmLabel={subs ? `Delete ${subs + 1} pages` : 'Delete page'} onCancel={onCancel} onConfirm={onConfirm}
      message={subs
        ? <>“{name}” has <b>{subs}</b> subpage{subs === 1 ? '' : 's'}. Deleting it removes all <b>{subs + 1}</b> pages and the pictures only they use. This cannot be undone.</>
        : <>Delete “{name}”? This cannot be undone.</>} />
  );
}
