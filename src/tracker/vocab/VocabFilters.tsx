import { useMemo } from 'react';
import type { VocabRow } from '../../db/db';
import { usePack } from '../../islands/store';
import { ARTICLES, LEVELS, VOCAB_TYPES } from '../shared/constants';
import type { Filters } from './search';

interface Props { filters: Filters; onChange: (f: Filters) => void; items: VocabRow[]; shown: number }

export function VocabFilters({ filters: f, onChange, items, shown }: Props) {
  const pack = usePack();
  const tags = useMemo(() => [...new Set(items.flatMap((v) => v.tags))].sort(), [items]);
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...f, [k]: v });
  const active = f.type || f.level || f.article || f.tag || f.status || f.q;

  return (
    <div className="vf" role="search" aria-label={pack.id === 'topic' ? 'Search and filter cards' : 'Search and filter words'}>
      <label className="vf-search">
        <span className="sr-only">{pack.id === 'topic' ? 'Search cards' : 'Search words'}</span>
        <input type="search" value={f.q} onChange={(e) => set('q', e.target.value)} placeholder={pack.id === 'topic' ? 'Search cards, tags…' : `Search ${pack.label}, meaning, tags…`} />
      </label>
      {pack.types.length > 0 && <Sel label="Type" value={f.type} onChange={(v) => set('type', v as Filters['type'])} options={VOCAB_TYPES.filter((t) => pack.types.includes(t.id)).map((t) => [t.id, t.label])} />}
      {pack.fields.level && <Sel label="Level" value={f.level} onChange={(v) => set('level', v as Filters['level'])} options={[...LEVELS.map((l) => [l, l] as [string, string]), ['none', 'No level']]} />}
      {pack.fields.article && <Sel label="Article" value={f.article} onChange={(v) => set('article', v as Filters['article'])} options={ARTICLES.map((a) => [a, a])} />}
      <Sel label="Tag" value={f.tag} onChange={(v) => set('tag', v)} options={tags.map((t) => [t, t])} />
      <Sel label="Status" value={f.status} onChange={(v) => set('status', v as Filters['status'])}
        options={[['new', 'New'], ['learning', 'Learning'], ['review', 'Review'], ['suspended', 'Suspended']]} />
      <label className="sel">
        <span>Sort</span>
        <select value={f.sort} onChange={(e) => set('sort', e.target.value as Filters['sort'])}>
          <option value="newest">Newest</option><option value="az">A–Z</option>{pack.fields.level && <option value="level">Level</option>}
        </select>
      </label>
      <span className="vf-count" aria-live="polite">{shown} of {items.length}</span>
      {active ? <button type="button" className="btn small" onClick={() => onChange({ ...f, q: '', type: '', level: '', article: '', tag: '', status: '' })}>Clear filters</button> : null}
    </div>
  );
}

function Sel({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="sel">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
