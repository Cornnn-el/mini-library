import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { db, type PageRow, type VocabRow } from '../db/db';
import { useIslands } from '../islands/store';
import { ArticleBadge } from '../tracker/shared/ArticleBadge';
import { fold } from '../tracker/vocab/search';
import { useEscLayer } from '../tracker/shared/useEscLayer';
import { ensureNotesIndex, notesSearch, useNotes } from './data';
import { plainText } from './extract';
import { Icon, type IconName } from '../icons/Icon';
import { PageGlyph } from './PageGlyph';
import { highlight, parseQuery, type Snippet } from './searchIndex';

export interface PaletteAction { id: string; label: string; run: () => void }
interface Item { key: string; group: 'Recent pages' | 'Pages' | 'Words' | 'Actions'; label: string; glyph?: React.ReactNode; sub?: string; marks?: [number, number][]; snippet?: Snippet; islandId?: string; kind: 'page' | 'word' | 'action'; id: string; run: () => void }

/** Text with highlighted ranges. */
function Marked({ text, marks }: { text: string; marks?: [number, number][] }) {
  if (!marks?.length) return <>{text}</>;
  const out: React.ReactNode[] = []; let at = 0;
  marks.forEach(([a, b], i) => { out.push(text.slice(at, a), <mark key={i}>{text.slice(a, b)}</mark>); at = b; });
  out.push(text.slice(at));
  return <>{out}</>;
}

const ACTION_ICON: Record<string, IconName> = { new: 'plus', notes: 'page', vocab: 'book', review: 'check', progress: 'rule', dark: 'moon', system: 'monitor', export: 'download', island: 'move' };

interface Props {
  actions: PaletteAction[];
  onClose: () => void;
  onOpenPage: (pageId: string, islandId: string) => void;
  onOpenWord: (wordId: string, islandId: string) => void;
}

/** Ctrl+K: search pages and words, run actions. Keyboard first: arrows move, Tab jumps between groups, Enter opens, Esc closes. */
export function Palette({ actions, onClose, onOpenPage, onOpenWord }: Props) {
  const activeIsland = useIslands((s) => s.activeId);
  const islands = useIslands((s) => s.islands);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [at, setAt] = useState(0);
  const ready = useNotes((s) => s.ready);
  const pages = useNotes((s) => s.pages);
  const words = useNotes((s) => s.words);
  const version = useNotes((s) => s.version);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const uid = useId();
  useEscLayer(true, onClose);
  useEffect(() => { void ensureNotesIndex(); }, []);

  const islandName = (id: string) => islands.find((i) => i.id === id)?.name ?? '';
  const done = (fn: () => void) => () => { onClose(); fn(); };

  const items = useMemo<Item[]>(() => {
    if (!ready) return [];
    const scope = all ? undefined : activeIsland;
    const query = q.trim();
    const pq = parseQuery(query);
    const qt = pq.tokens;
    const acts: Item[] = actions
      .filter((a) => pq.literal !== undefined ? highlight(a.label, pq).length > 0 : !qt.length || qt.every((t) => fold(a.label).includes(t)))
      .map((a) => ({ key: 'a:' + a.id, group: 'Actions', label: a.label, glyph: <Icon name={ACTION_ICON[a.id] ?? 'chevron-right'} />, kind: 'action', id: a.id, run: done(a.run) }));
    if (!query) {
      const recent = [...pages].filter(([, p]) => !scope || p.islandId === scope).sort((a, b) => b[1].updatedAt - a[1].updatedAt).slice(0, 7);
      return [
        ...recent.map(([id, p]): Item => ({ key: 'r:' + id, group: 'Recent pages', label: p.title.trim() || 'Untitled', glyph: <PageGlyph icon={p.icon} />, islandId: p.islandId, kind: 'page', id, run: done(() => onOpenPage(id, p.islandId)) })),
        ...acts,
      ];
    }
    const hits = notesSearch(query, { islandId: scope, limit: 60 });
    const pageItems = hits.filter((h) => h.kind === 'page' && pages.has(h.id)).slice(0, 8).map((h): Item => {
      const p = pages.get(h.id)!; const title = p.title.trim() || 'Untitled';
      return { key: 'p:' + h.id, group: 'Pages', label: title, glyph: <PageGlyph icon={p.icon} />, marks: highlight(title, pq), snippet: h.snippet, islandId: h.islandId, kind: 'page', id: h.id, run: done(() => onOpenPage(h.id, h.islandId)) };
    });
    const wordItems = hits.filter((h) => h.kind === 'word' && words.has(h.id)).slice(0, 8).map((h): Item => {
      const w = words.get(h.id)!; const label = (w.article ? w.article + ' ' : '') + w.lemma;
      return { key: 'w:' + h.id, group: 'Words', label, glyph: <Icon name="book" />, sub: w.meaning, marks: highlight(label, pq), islandId: h.islandId, kind: 'word', id: h.id, run: done(() => onOpenWord(h.id, h.islandId)) };
    });
    return [...pageItems, ...wordItems, ...acts];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, all, ready, version, pages, words, activeIsland, actions]);

  useEffect(() => setAt(0), [q, all]);
  const cur = items[Math.min(at, items.length - 1)];
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [at, items]);

  const jumpGroup = (dir: 1 | -1) => {
    if (!items.length) return;
    const groups = items.map((i) => i.group);
    const here = groups[at];
    if (dir === 1) { const n = groups.findIndex((g, i) => i > at && g !== here); setAt(n < 0 ? 0 : n); }
    else { const start = groups.indexOf(here); if (start > 0) setAt(groups.indexOf(groups[start - 1])); else setAt(groups.indexOf(groups[groups.length - 1])); }
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Tab') { e.preventDefault(); jumpGroup(e.shiftKey ? -1 : 1); }
    else if (e.key === 'Enter' && cur) { e.preventDefault(); cur.run(); }
  };

  let last = '';
  return (
    <div className="pal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pal" role="dialog" aria-modal="true" aria-label="Search">
        <div className="pal-top">
          <Icon name="search" className="pal-search" /><input className="pal-in" ref={input} autoFocus role="combobox" aria-expanded="true" aria-controls={uid + 'l'} aria-activedescendant={cur ? uid + cur.key : undefined} aria-autocomplete="list"
            placeholder="Search pages, words and actions" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} />
          <button type="button" className="btn small" aria-pressed={all} onClick={() => { setAll((v) => !v); input.current?.focus(); }} title="Search this island or every island">{all ? 'All islands' : 'This island'}</button>
        </div>
        <div className="pal-body">
          <div className="pal-list" id={uid + 'l'} role="listbox" aria-label="Results" ref={list}>
            {!ready && <p className="help">Loading…</p>}
            {ready && !items.length && <p className="help">Nothing found.</p>}
            {items.map((it, i) => {
              const head = it.group !== last; last = it.group;
              return (
                <div key={it.key}>
                  {head && <div className="pal-group" role="presentation">{it.group}</div>}
                  <div id={uid + it.key} role="option" aria-selected={i === at} className={'pal-item' + (i === at ? ' on' : '')} onMouseMove={() => setAt(i)} onClick={it.run}>
                    {it.glyph && <span className="pal-glyph">{it.glyph}</span>}<span className="pal-label"><Marked text={it.label} marks={it.marks} />{it.sub && <span className="pal-sub"> · {it.sub}</span>}</span>
                    {all && it.islandId && <span className="pal-badge">{islandName(it.islandId)}</span>}
                    {it.snippet && <span className="pal-snip"><Marked text={it.snippet.text} marks={it.snippet.marks} /></span>}
                  </div>
                </div>
              );
            })}
          </div>
          <Preview item={cur} q={q} />
        </div>
      </div>
    </div>
  );
}

/** Right-hand preview of the highlighted result: page text or word card. */
function Preview({ item, q }: { item?: Item; q: string }) {
  const [page, setPage] = useState<PageRow>();
  const [word, setWord] = useState<VocabRow>();
  useEffect(() => {
    setPage(undefined); setWord(undefined);
    if (!item || item.kind === 'action') return;
    let alive = true;
    if (item.kind === 'page') void db.pages.get(item.id).then((r) => alive && setPage(r));
    else void db.vocab.get(item.id).then((r) => alive && setWord(r));
    return () => { alive = false; };
  }, [item?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const pq = parseQuery(q);
  if (page) {
    const full = plainText(page.content);
    const first = highlight(full, pq)[0]?.[0] ?? 0;
    const text = full.slice(Math.max(0, first - 120), Math.max(0, first - 120) + 700);
    const title = page.title.trim() || 'Untitled';
    return <div className="pal-prev"><h3><PageGlyph icon={page.icon} size={18} /> <Marked text={title} marks={highlight(title, pq)} /></h3><p>{first > 120 && '… '}<Marked text={text} marks={highlight(text, pq)} />{!text && <i>Empty page</i>}</p></div>;
  }
  if (word) {
    return (
      <div className="pal-prev">
        <h3><ArticleBadge article={word.article} /> <Marked text={word.lemma} marks={highlight(word.lemma, pq)} />{word.reading && <small> {word.reading}</small>}</h3>
        <p><Marked text={word.meaning} marks={highlight(word.meaning, pq)} /></p>
        {word.examples.slice(0, 2).map((e, i) => <p key={i} className="pal-ex"><Marked text={e.de} marks={highlight(e.de, pq)} />{e.tr && <><br /><span><Marked text={e.tr} marks={highlight(e.tr, pq)} /></span></>}</p>)}
        {word.tags.length > 0 && <p className="pal-tags">{word.tags.map((t) => <span key={t} className="pill tag">{t}</span>)}</p>}
      </div>
    );
  }
  return <div className="pal-prev pal-none">{item?.kind === 'action' ? item.label : ''}</div>;
}
