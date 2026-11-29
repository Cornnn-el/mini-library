import { useId, useRef, type ReactNode } from 'react';
import { altChar, insertText, UMLAUTS } from './umlaut';

interface Props {
  label: ReactNode;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  /** Adds a "hide word" button that wraps the selection in {{ }} for cloze cards. */
  cloze?: boolean;
  placeholder?: string;
  className?: string;
  inputRef?: React.Ref<HTMLInputElement | HTMLTextAreaElement>;
  required?: boolean;
  hideLabel?: boolean;
  lang?: string;
  list?: string;
  onEnter?: (e: React.KeyboardEvent) => void;
}

/** Text input for German: umlaut buttons under it, Alt+a/o/u/s shortcuts, no auto-conversion. */
export function GermanField(p: Props) {
  const id = useId();
  const local = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const setRef = (el: HTMLInputElement | HTMLTextAreaElement | null) => {
    local.current = el;
    if (typeof p.inputRef === 'function') p.inputRef(el);
    else if (p.inputRef) (p.inputRef as React.RefObject<HTMLInputElement | HTMLTextAreaElement | null>).current = el;
  };

  const apply = (text: string, wrap = false) => {
    const el = local.current;
    if (!el) return;
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    const ins = wrap ? `{{${el.value.slice(s, e)}}}` : text;
    const r = insertText(el.value, s, e, ins);
    p.onChange(r.value);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.caret, r.caret); });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const ch = altChar(e.code, e.shiftKey);
      if (ch) { e.preventDefault(); apply(ch); return; }
    }
    if (e.key === 'Enter' && p.onEnter && !p.multiline) p.onEnter(e);
  };

  const common = {
    id, ref: setRef as React.Ref<never>, value: p.value, placeholder: p.placeholder, required: p.required,
    lang: p.lang ?? 'de', spellCheck: false, autoComplete: 'off', onKeyDown,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => p.onChange(e.target.value),
    'aria-keyshortcuts': 'Alt+A Alt+O Alt+U Alt+S',
  };

  return (
    <div className={'gf ' + (p.className ?? '')}>
      <div className="gf-head">
        <label htmlFor={id} className={p.hideLabel ? 'sr-only' : 'lbl'}>{p.label}</label>
      <div className="umbar" role="group" aria-label="Special German letters">
        {UMLAUTS.map((u) => (
          <button key={u} type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => apply(u)} aria-label={`Insert ${u}`}>{u}</button>
        ))}
        {p.cloze && (
          <button type="button" tabIndex={-1} className="cloze-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('', true)}
            title="Select the word to hide, then press this" aria-label="Hide selected word (cloze)">{'{{ }}'}</button>
        )}
      </div>
      </div>
      {p.multiline ? <textarea {...common} rows={2} /> : <input {...common} type="text" list={p.list} />}
    </div>
  );
}
