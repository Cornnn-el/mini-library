import { THEMES } from '../themes/themes';

/** Swatch cards. A radio group, so arrow keys move between themes. */
export function ThemePicker({ value, onChange, label = 'Theme' }: { value: string; onChange: (id: string) => void; label?: string }) {
  return (
    <div className="th-pick" role="radiogroup" aria-label={label}>
      {THEMES.map((t) => (
        <label key={t.id} className={'th-card' + (value === t.id ? ' on' : '')}>
          <input type="radio" name="island-theme" value={t.id} checked={value === t.id} onChange={() => onChange(t.id)} />
          <span className="th-sw" aria-hidden="true">{t.swatch.map((c) => <i key={c} style={{ background: c }} />)}</span>
          <span className="th-name">{t.name}</span>
        </label>
      ))}
    </div>
  );
}
