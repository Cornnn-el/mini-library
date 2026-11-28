import type { PageRow } from '../db/db';

const SPINES = ['var(--brick)', 'var(--teal)', 'var(--ink)', 'var(--ochre)'];

interface Props {
  pages: PageRow[];
  currentId: string | null;
  open: boolean; // drawer state on narrow screens
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRemove: (id: string) => void;
}

/** Pages shelved like book spines. */
export function Sidebar({ pages, currentId, open, onSelect, onCreate, onRemove }: Props) {
  return (
    <aside className={'lib-side' + (open ? ' open' : '')}>
      <h2>Library</h2>
      <ul className="shelf">
        {pages.map((p, i) => (
          <li key={p.id} className={'spine' + (p.id === currentId ? ' cur' : '')} style={{ ['--spine' as string]: SPINES[i % SPINES.length] }}>
            <button className="spine-open" onClick={() => onSelect(p.id)} aria-current={p.id === currentId}>
              {p.title || 'Untitled'}
            </button>
            <button
              className="spine-del"
              aria-label={`Delete page ${p.title || 'Untitled'}`}
              onClick={() => { if (confirm(`Delete "${p.title || 'Untitled'}"? This cannot be undone.`)) onRemove(p.id); }}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <button className="new-page" onClick={onCreate}>New page</button>
    </aside>
  );
}
