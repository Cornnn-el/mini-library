import { useEffect, useRef, useState } from 'react';
import { useEscLayer } from '../tracker/shared/useEscLayer';
import type { FontStyle, PageSettings } from './pageSettings';

const FONTS: { id: FontStyle; label: string }[] = [{ id: 'default', label: 'Default' }, { id: 'serif', label: 'Serif' }, { id: 'mono', label: 'Mono' }];

/** The "Aa" menu in the page header: font style, small text, full width, table of contents. */
export function PageMenu({ settings, onChange }: { settings: PageSettings; onChange: (c: Partial<PageSettings>) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useEscLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  const check = (key: 'smallText' | 'fullWidth' | 'toc', label: string) => (
    <label className="check"><input type="checkbox" checked={settings[key]} onChange={(e) => onChange({ [key]: e.target.checked })} /> {label}</label>
  );
  return (
    <span className="aa" ref={root}>
      <button type="button" className="btn small aa-btn" aria-haspopup="dialog" aria-expanded={open} aria-label="Page appearance" title="Page appearance" onClick={() => setOpen((v) => !v)}>Aa</button>
      {open && (
        <div className="aa-pop" role="dialog" aria-label="Page appearance">
          <fieldset className="radios">
            <legend>Font</legend>
            {FONTS.map((f) => (
              <label key={f.id}><input type="radio" name="page-font" checked={settings.fontStyle === f.id} onChange={() => onChange({ fontStyle: f.id })} /> <span className={'aa-f aa-' + f.id}>{f.label}</span></label>
            ))}
          </fieldset>
          {check('smallText', 'Small text')}
          {check('fullWidth', 'Full width')}
          {check('toc', 'Table of contents')}
        </div>
      )}
    </span>
  );
}
