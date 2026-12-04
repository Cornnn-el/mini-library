import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { IslandRow } from '../db/db';
import { downloadBlob } from '../backup/download';
import { backupFileName, exportBackup } from '../backup/exporter';
import { LANGUAGE_CHOICES } from '../languages/packs';
import { Dialog } from '../tracker/shared/Dialog';
import { themeFor } from '../themes/themes';
import '../tracker/shared/shared.css';
import './islands.css';
import { islandCounts } from './repo';
import { useApp } from '../store/app';
import { useIslands } from './store';
import { ThemePicker } from './ThemePicker';

type View = { v: 'list' } | { v: 'new' } | { v: 'edit'; id: string } | { v: 'delete'; id: string };

const kindLabel = (i: IslandRow) => (i.kind === 'topic' ? 'Topic' : LANGUAGE_CHOICES.find((l) => l.code === i.languageCode)?.label ?? (i.languageCode ?? 'Language').toUpperCase());

/** Island list and forms. Rendered in <body>, so it sits above the library, the world HUD and the mini music bar. */
export function IslandPanel({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<View>({ v: 'list' });
  const islands = useIslands((s) => s.islands);
  const activeId = useIslands((s) => s.activeId);
  const reviewActive = useIslands((s) => s.reviewActive);
  const [msg, setMsg] = useState('');
  const open = islands.filter((i) => !i.archived);
  const title = { list: 'Islands', new: 'New island', edit: 'Edit island', delete: 'Delete island' }[view.v];

  const go = (v: View) => { setMsg(''); setView(v); };
  const back = () => go({ v: 'list' });

  return createPortal(
    <Dialog title={title} onClose={view.v === 'list' ? onClose : back}>
      {view.v === 'list' && (
        <>
          {reviewActive && <p className="isl-warn" role="status">A review session is open. Finish or stop it before switching or adding islands.</p>}
          {msg && <p className="isl-warn" role="alert">{msg}</p>}
          <ul className="isl-list">
            {islands.map((i) => (
              <li key={i.id} className={'isl-row' + (i.id === activeId ? ' on' : '') + (i.archived ? ' arch' : '')}>
                <span className="isl-sw" aria-hidden="true">{themeFor(i.themeId).swatch.slice(0, 3).map((c) => <i key={c} style={{ background: c }} />)}</span>
                <span className="isl-name">
                  <b>{i.name}</b>
                  <small>{kindLabel(i)} · {i.buildingName || themeFor(i.themeId).defaultBuildingName}{i.archived ? ' · archived' : ''}</small>
                </span>
                {i.id === activeId && <span className="pill isl-active">Active</span>}
                <span className="isl-act">
                  {i.id !== activeId && !i.archived && (
                    <button type="button" className="btn small primary" disabled={reviewActive} aria-label={`Switch to ${i.name}`}
                      onClick={async () => {
                        const app = useApp.getState();
                        if (app.mode === 'library') { const r = await useIslands.getState().switchTo(i.id); if (r.ok) onClose(); else setMsg('Finish or stop your review before switching islands.'); return; }
                        // In a town or at sea: fade straight to that island's pier, no sailing.
                        onClose();
                        if (!(await app.travelTo(i.id))) app.setNotice('Finish or stop your review before switching islands.');
                      }}>Switch</button>
                  )}
                  <button type="button" className="btn small" aria-label={`Edit ${i.name}`} onClick={() => go({ v: 'edit', id: i.id })}>Edit</button>
                  <button type="button" className="btn small" aria-label={`${i.archived ? 'Unarchive' : 'Archive'} ${i.name}`}
                    disabled={!i.archived && open.length <= 1}
                    title={!i.archived && open.length <= 1 ? 'The last open island cannot be archived' : undefined}
                    onClick={async () => { try { await useIslands.getState().archive(i.id, !i.archived); setMsg(''); } catch (e) { setMsg((e as Error).message); } }}>{i.archived ? 'Unarchive' : 'Archive'}</button>
                  <button type="button" className="btn small danger" aria-label={`Delete ${i.name}`}
                    disabled={!i.archived && open.length <= 1}
                    title={!i.archived && open.length <= 1 ? 'The last open island cannot be deleted' : undefined}
                    onClick={() => go({ v: 'delete', id: i.id })}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
          <button type="button" className="btn primary isl-new" disabled={reviewActive} onClick={() => go({ v: 'new' })}>New island</button>
        </>
      )}
      {view.v === 'new' && <NewForm onDone={onClose} onCancel={back} />}
      {view.v === 'edit' && <EditForm id={view.id} onDone={back} />}
      {view.v === 'delete' && <DeleteForm id={view.id} onDone={back} />}
    </Dialog>,
    document.body,
  );
}

function NewForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'language' | 'topic'>('language');
  const [code, setCode] = useState('ja');
  const [themeId, setThemeId] = useState('japan');
  const [building, setBuilding] = useState(themeFor('japan').defaultBuildingName);
  const [touched, setTouched] = useState(false); // once the person types a building name, theme changes stop overwriting it
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const pickTheme = (id: string) => { setThemeId(id); if (!touched) setBuilding(themeFor(id).defaultBuildingName); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await useIslands.getState().create({ name: name || (kind === 'topic' ? 'New topic' : LANGUAGE_CHOICES.find((l) => l.code === code)?.label ?? 'New island'), kind, languageCode: kind === 'language' ? code : undefined, themeId, buildingName: building });
      onDone();
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };

  return (
    <form className="isl-form" onSubmit={submit}>
      <label className="gf"><span className="lbl">Name</span><input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'topic' ? 'e.g. Biology' : 'e.g. Japanese'} maxLength={60} /></label>
      <fieldset className="isl-kind">
        <legend className="lbl">Kind</legend>
        <label><input type="radio" name="kind" checked={kind === 'language'} onChange={() => setKind('language')} /> Language</label>
        <label><input type="radio" name="kind" checked={kind === 'topic'} onChange={() => setKind('topic')} /> Topic</label>
      </fieldset>
      {kind === 'language' && (
        <label className="gf sel"><span className="lbl">Language</span>
          <select value={code} onChange={(e) => setCode(e.target.value)}>{LANGUAGE_CHOICES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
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
        <button type="submit" className="btn primary" disabled={busy}>Create and switch</button>
      </div>
    </form>
  );
}

function EditForm({ id, onDone }: { id: string; onDone: () => void }) {
  const island = useIslands((s) => s.islands.find((i) => i.id === id));
  const [name, setName] = useState(island?.name ?? '');
  const [building, setBuilding] = useState(island?.buildingName ?? '');
  const [themeId, setThemeId] = useState(island?.themeId ?? 'german');
  const [err, setErr] = useState('');
  if (!island) return <p className="help">This island no longer exists.</p>;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setErr('Enter a name.'); return; }
    await useIslands.getState().update(id, { name: name.trim(), buildingName: building.trim(), themeId });
    onDone();
  };
  return (
    <form className="isl-form" onSubmit={submit}>
      <label className="gf"><span className="lbl">Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
      <label className="gf"><span className="lbl">Building name</span><input value={building} onChange={(e) => setBuilding(e.target.value)} maxLength={24} placeholder={themeFor(themeId).defaultBuildingName} /></label>
      <ThemePicker value={themeId} onChange={setThemeId} />
      <p className="help">The kind and language of an island cannot change after it is made, because its cards depend on them.</p>
      {err && <p className="qa-warn" role="alert">{err}</p>}
      <div className="isl-foot"><button type="button" className="btn" onClick={onDone}>Cancel</button><button type="submit" className="btn primary">Save</button></div>
    </form>
  );
}

function DeleteForm({ id, onDone }: { id: string; onDone: () => void }) {
  const island = useIslands((s) => s.islands.find((i) => i.id === id));
  const [typed, setTyped] = useState('');
  const [counts, setCounts] = useState<{ pages: number; vocab: number; reviews: number } | null>(null);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void islandCounts(id).then(setCounts); }, [id]);
  const ok = useMemo(() => !!island && typed.trim() === island.name, [typed, island]);
  if (!island) return <p className="help">This island no longer exists.</p>;

  const exportFirst = async () => {
    setBusy(true); setErr('');
    try {
      window.dispatchEvent(new Event('ml:flush'));
      downloadBlob(await exportBackup({ includeMusic: false }), backupFileName());
      setSaved(true);
    } catch (e) { setErr('Could not make the backup: ' + (e as Error).message); }
    setBusy(false);
  };
  const del = async () => {
    setBusy(true);
    try { window.dispatchEvent(new Event('ml:flush')); await useIslands.getState().remove(id); onDone(); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };

  return (
    <div className="isl-form">
      <p className="dlg-msg">Delete <b>{island.name}</b> for good? This removes
        {counts ? <> its <b>{counts.pages}</b> page{counts.pages === 1 ? '' : 's'}, <b>{counts.vocab}</b> word{counts.vocab === 1 ? '' : 's'}, their cards, <b>{counts.reviews}</b> review{counts.reviews === 1 ? '' : 's'}, study log entries and pictures nobody else uses</> : ' everything in it'}.
        Music and other islands stay. It cannot be undone.</p>
      <div className="isl-save">
        <button type="button" className="btn" onClick={() => void exportFirst()} disabled={busy}>Download a backup first</button>
        {saved && <span className="help" role="status">Backup downloaded.</span>}
      </div>
      <label className="gf"><span className="lbl">Type the island name <b>{island.name}</b> to confirm</span>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} data-autofocus /></label>
      {err && <p className="qa-warn" role="alert">{err}</p>}
      <div className="isl-foot">
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
        <button type="button" className="btn danger" disabled={!ok || busy} onClick={() => void del()}>Delete island</button>
      </div>
    </div>
  );
}
