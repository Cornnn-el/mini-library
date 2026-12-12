import { Icon } from '../../icons/Icon';
import { useId, useMemo, useState } from 'react';

/** Chips + a text box. Enter or comma adds; suggestions come from tags already used. */
export function TagInput({ tags, onChange, all }: { tags: string[]; onChange: (t: string[]) => void; all: string[] }) {
  const id = useId();
  const [text, setText] = useState('');
  const options = useMemo(() => all.filter((t) => !tags.includes(t)), [all, tags]);

  const add = (raw: string) => {
    const t = raw.trim().toLowerCase().replace(/[;,|]/g, ' ').trim();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setText('');
  };

  return (
    <div className="gf">
      <label htmlFor={id} className="lbl">Tags</label>
      <div className="tagbox">
        {tags.map((t) => (
          <span key={t} className="pill tag">{t}<button type="button" aria-label={`Remove tag ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))}><Icon name="close" size={12} /></button></span>
        ))}
        <input
          id={id} list={id + '-l'} value={text} placeholder={tags.length ? '' : 'Add a tag, press Enter'} autoComplete="off"
          onChange={(e) => { const v = e.target.value; if (v.endsWith(',')) add(v); else setText(v); }}
          onBlur={() => add(text)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { if (text.trim()) { e.preventDefault(); add(text); } }
            else if (e.key === 'Backspace' && !text && tags.length) onChange(tags.slice(0, -1));
          }}
        />
        <datalist id={id + '-l'}>{options.map((t) => <option key={t} value={t} />)}</datalist>
      </div>
    </div>
  );
}
