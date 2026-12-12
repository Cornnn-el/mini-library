import { useEffect, useRef, useState } from 'react';
import { Icon, type IconName } from '../icons/Icon';
import { useEscLayer } from '../tracker/shared/useEscLayer';
import type { ThemePref } from './themePref';
import { useTheme } from './useTheme';

const CHOICES: { id: ThemePref; label: string; icon: IconName }[] = [{ id: 'light', label: 'Light', icon: 'sun' }, { id: 'night', label: 'Night', icon: 'moon' }, { id: 'system', label: 'System', icon: 'monitor' }];

/** Sun/moon button in the library bar with the three choices: Light, Night, System. */
export function ThemeButton() {
  const { pref, setPref } = useTheme();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  useEscLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);
  return (
    <span className="theme-btn" ref={root}>
      <button type="button" className="bar-btn" aria-haspopup="menu" aria-expanded={open} aria-label={`Theme: ${pref}`} title={`Theme: ${pref}`} onClick={() => setOpen((v) => !v)}>
        <Icon name={CHOICES.find((c) => c.id === pref)!.icon} />
      </button>
      {open && (
        <div className="row-menu theme-pop" role="menu">
          {CHOICES.map((c) => (
            <button key={c.id} type="button" role="menuitemradio" aria-checked={pref === c.id} onClick={() => { setPref(c.id); setOpen(false); }}><Icon name={c.icon} /><span>{c.label}</span>{pref === c.id && <Icon name="check" className="menu-check" />}</button>
          ))}
        </div>
      )}
    </span>
  );
}
