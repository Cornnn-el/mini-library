import { useId, useRef, type ReactNode } from 'react';
import { usePack } from '../../islands/store';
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

/**
 * Text input for the open island's language. German: umlaut buttons and Alt+a/o/u/s. Spanish, French, Italian,
 * Portuguese: an accent row. Other languages and topics: no helper row. Fields tagged with another `lang`
 * (translations) get the German row only on a German island, as before.
 * No auto-conversion in any case.
 */
export function GermanField(p: Props) {
  const pack = usePack();
  const own = p.lang === undefined; // a field in the island's own language
  const helper = pack.helpers.kind === 'umlaut' ? pack.helpers : own ? pack.helpers : { kind: 'none' as const };
  const chars = helper.kind === 'umlaut' ? [...UMLAUTS] : helper.kind === 'accents' ? helper.chars : [];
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
    if (helper.kind === 'umlaut' && e.altKey && !e.ctrlKey && !e.metaKey) {
      const ch = altChar(e.code, e.shiftKey);
      if (ch) { e.preventDefault(); apply(ch); return; }
    }
    if (e.key === 'Enter' && p.onEnter && !p.multiline) p.onEnter(e);
  };

  const common = {
    id, ref: setRef as React.Ref<never>, value: p.value, placeholder: p.placeholder, required: p.required,
    lang: p.lang ?? (pack.code || undefined), spellCheck: false, autoComplete: 'off', onKeyDown,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => p.onChange(e.target.value),
    'aria-keyshortcuts': helper.kind === 'umlaut' ? 'Alt+A Alt+O Alt+U Alt+S' : undefined,
  };

  return (
    <div className={'gf ' + (p.className ?? '')}>
      <div className="gf-head">
        <label htmlFor={id} className={p.hideLabel ? 'sr-only' : 'lbl'}>{p.label}</label>
        {(chars.length > 0 || p.cloze) && <div className="umbar" role="group" aria-label={pack.helperLabel || 'Text helpers'}>
          {chars.map((u) => (
            <button key={u} type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => apply(u)} aria-label={`Insert ${u}`}>{u}</button>
          ))}
          {p.cloze && (
            <button type="button" tabIndex={-1} className="cloze-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => apply('', true)}
              title="Select the word to hide, then press this" aria-label="Hide selected word (cloze)">{'{{ }}'}</button>
          )}
        </div>}
      </div>
      {p.multiline ? <textarea {...common} rows={2} /> : <input {...common} type="text" list={p.list} />}
    </div>
  );
}
