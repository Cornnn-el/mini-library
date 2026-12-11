import { useState } from 'react';
import type { IslandRow } from '../db/db';
import { LANGUAGE_CHOICES } from '../languages/packs';
import { themeFor } from '../themes/themes';
import { defaultThemeId, themeAfterChange } from './defaultTheme';
import { useActiveIsland, useIslands } from './store';
import { ThemePicker } from './ThemePicker';

interface Props {
  onDone: (row: IslandRow) => void;
  onCancel: () => void;
  /** Called when the island starts being written, and when that fails (the sea overlay tracks both). */
  onStart?: () => void;
  onFail?: () => void;
  submitLabel?: string;
}

/** The New island form, shared by the island panel and the "chart this island" overlay at sea. */
export function NewIslandForm({ onDone, onCancel, onStart, onFail, submitLabel = 'Create and switch' }: Props) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'language' | 'topic'>('language');
  const [code, setCode] = useState('ja');
  const active = useActiveIsland();
  const activeTheme = active?.themeId ?? 'german';
  const [themeId, setThemeId] = useState(defaultThemeId('language', 'ja', activeTheme));
  const [themeTouched, setThemeTouched] = useState(false); // once the theme picker was used, language and kind stop overriding it
  const [building, setBuilding] = useState(themeFor(defaultThemeId('language', 'ja', activeTheme)).defaultBuildingName);
  const [touched, setTouched] = useState(false); // once the person types a building name, theme changes stop overwriting it
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const applyTheme = (id: string) => { setThemeId(id); if (!touched) setBuilding(themeFor(id).defaultBuildingName); };
  const pickTheme = (id: string) => { setThemeTouched(true); applyTheme(id); };
  const follow = (k: 'language' | 'topic', c: string) => applyTheme(themeAfterChange(themeTouched, themeId, k, c, activeTheme));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); onStart?.();
    try {
      const row = await useIslands.getState().create({ name: name || (kind === 'topic' ? 'New topic' : LANGUAGE_CHOICES.find((l) => l.code === code)?.label ?? 'New island'), kind, languageCode: kind === 'language' ? code : undefined, themeId, buildingName: building });
      onDone(row);
    } catch (x) { setErr((x as Error).message); setBusy(false); onFail?.(); }
  };

  return (
    <form className="isl-form" onSubmit={submit}>
      <label className="gf"><span className="lbl">Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'topic' ? 'e.g. Biology' : 'e.g. Japanese'} maxLength={60} /></label>
      <fieldset className="isl-kind">
        <legend className="lbl">Kind</legend>
        <label><input type="radio" name="kind" checked={kind === 'language'} onChange={() => { setKind('language'); follow('language', code); }} /> Language</label>
        <label><input type="radio" name="kind" checked={kind === 'topic'} onChange={() => { setKind('topic'); follow('topic', code); }} /> Topic</label>
      </fieldset>
      {kind === 'language' && (
        <label className="gf sel"><span className="lbl">Language</span>
          <select value={code} onChange={(e) => { setCode(e.target.value); follow(kind, e.target.value); }}>{LANGUAGE_CHOICES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
        </label>
      )}
      <p className="help">{kind === 'topic' ? 'A topic island has notes and flashcards with a front and a back. No grammar fields or speech.' : 'A language island has notes plus words with meanings, examples and spaced-repetition cards.'}</p>
      <ThemePicker value={themeId} onChange={pickTheme} />
      <label className="gf"><span className="lbl">Building name (sign above the library door)</span>
        <input value={building} onChange={(e) => { setBuilding(e.target.value); setTouched(true); }} maxLength={24} />
      </label>
      {err && <p className="qa-warn" role="alert">{err}</p>}
      <div className="isl-foot">
        <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy}>{submitLabel}</button>
      </div>
    </form>
  );
}

