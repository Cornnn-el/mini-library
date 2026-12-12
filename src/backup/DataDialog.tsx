import { Icon } from '../icons/Icon';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePlayer } from '../player/store';
import { Dialog } from '../tracker/shared/Dialog';
import { useEscLayer } from '../tracker/shared/useEscLayer';
import '../tracker/shared/shared.css';
import './backup.css';
import { canPickFolder, downloadBlob, pickSaveTarget, writeToHandle } from './download';
import { backupFileName, estimateSizes, exportBackup } from './exporter';
import { BackupError, isAbort, type TableName } from './format';
import { formatBytes, lastBackupLabel } from './health';
import { deleteAllData, parseBackup, previewImport, runImport, type ImportPreview, type ImportResult, type Mode, type ParsedBackup } from './importer';
import { resetNotesIndex } from '../notes/data';
import { storageInfo, type StorageInfo } from './status';

const ROWS: [TableName, string][] = [
  ['islands', 'Islands'], ['pages', 'Notes'], ['files', 'Attachments'], ['tracks', 'Songs'], ['vocab', 'Vocabulary'], ['cards', 'Cards'],
  ['reviews', 'Review history'], ['studyLog', 'Study log'], ['settings', 'Settings'],
];

const flush = () => new Promise<void>((r) => { dispatchEvent(new Event('ml:flush')); setTimeout(r, 60); }); // let the editor save typing first
const msg = (e: unknown) => (e instanceof BackupError ? e.message : `Something went wrong: ${(e as Error)?.message ?? e}`);
const fmtDate = (iso: string) => { const d = new Date(iso); return Number.isNaN(+d) ? 'unknown date' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); };

export function DataDialog({ onClose, onBackedUp }: { onClose: () => void; onBackedUp: () => void }) {
  const [view, setView] = useState<'home' | 'delete'>('home');
  const [includeMusic, setIncludeMusic] = useState(false);
  const [sizes, setSizes] = useState<{ withoutMusic: number; withMusic: number } | null>(null);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [last, setLast] = useState<number | undefined>();
  const [exp, setExp] = useState<{ f: number; label: string } | null>(null);
  const [expNote, setExpNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ParsedBackup | null>(null);
  const [fileName, setFileName] = useState('');
  const [mode, setMode] = useState<Mode>('merge');
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [typed, setTyped] = useState('');
  const [imp, setImp] = useState<{ f: number; label: string; cancellable: boolean } | null>(null);
  const [impErr, setImpErr] = useState<string | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [delTyped, setDelTyped] = useState('');
  const [delBackedUp, setDelBackedUp] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const alive = useRef(true);

  const busy = !!exp || !!imp || parsing;
  const refreshHealth = useCallback(async (ask = false) => {
    setInfo(await storageInfo(ask));
    const { db } = await import('../db/db');
    setLast((await db.settings.get('main'))?.lastBackupAt);
  }, []);

  useEffect(() => { alive.current = true; return () => { alive.current = false; abort.current?.abort(); }; }, []);
  useEffect(() => { void refreshHealth(true); void estimateSizes().then((s) => alive.current && setSizes(s)).catch(() => { }); }, [refreshHealth]);
  useEffect(() => {
    if (!parsed) { setPreview(null); return; }
    let on = true;
    void previewImport(parsed, mode).then((p) => on && setPreview(p)).catch((e) => on && setImpErr(msg(e)));
    return () => { on = false; };
  }, [parsed, mode]);

  const close = () => {
    if (imp && !imp.cancellable) return; // the write is running: let it finish
    abort.current?.abort();
    if (done) { location.reload(); return; }
    onClose();
  };
  useEscLayer(view === 'delete' && !busy, () => setView('home'));

  /** Build a backup and hand it to the person. Resolves true when finished, false when cancelled. */
  async function exportAndSave(opts: { music: boolean; name?: string; label: string; target?: Awaited<ReturnType<typeof pickSaveTarget>> }) {
    const ac = new AbortController();
    abort.current = ac;
    setExp({ f: 0, label: opts.label });
    try {
      await flush();
      const blob = await exportBackup({ includeMusic: opts.music, signal: ac.signal, onProgress: (f) => alive.current && setExp({ f, label: opts.label }) });
      const name = opts.name ?? backupFileName();
      if (opts.target) await writeToHandle(opts.target, blob); else downloadBlob(blob, name);
      if (alive.current) { setExpNote({ ok: true, text: `Backup saved: ${name} (${formatBytes(blob.size)}).` }); void refreshHealth(); }
      onBackedUp();
      return true;
    } catch (e) {
      if (alive.current) setExpNote(isAbort(e) ? { ok: false, text: 'Export cancelled. Nothing was saved.' } : { ok: false, text: msg(e) });
      return false;
    } finally { if (alive.current) setExp(null); abort.current = null; }
  }

  async function onExport(toFolder: boolean) {
    setExpNote(null);
    let target;
    if (toFolder) {
      try { target = await pickSaveTarget(backupFileName()); } catch (e) { setExpNote({ ok: false, text: msg(e) }); return; }
      if (!target) return;
    }
    await exportAndSave({ music: includeMusic, label: 'Building backup…', target: target ?? undefined });
  }

  async function onPick(f: File | undefined) {
    setParsed(null); setPreview(null); setImpErr(null); setDone(null); setTyped(''); setMode('merge');
    if (!f) return;
    setFileName(f.name);
    setParsing(true);
    try { const p = await parseBackup(f); if (alive.current) setParsed(p); }
    catch (e) { if (alive.current) setImpErr(msg(e)); }
    finally { if (alive.current) setParsing(false); }
  }

  async function onImport() {
    if (!parsed) return;
    setImpErr(null);
    const ac = new AbortController();
    abort.current = ac;
    try {
      if (mode === 'replace') {
        setImp({ f: 0, label: 'Saving a safety backup of your current data…', cancellable: true });
        const d = new Date();
        const ok = await exportBackup({ includeMusic: true, signal: ac.signal, onProgress: (f) => alive.current && setImp({ f: f * 0.5, label: 'Saving a safety backup of your current data…', cancellable: true }) })
          .then((b) => { downloadBlob(b, backupFileName(d).replace('backup', 'safety-backup')); return true; });
        if (!ok) return;
      }
      await flush();
      usePlayer.getState().dispose(); // stop the music and keep it from saving old state over the restored data
      const base = mode === 'replace' ? 0.5 : 0;
      setImp({ f: base, label: 'Restoring…', cancellable: true });
      const res = await runImport(parsed, mode, {
        signal: ac.signal,
        onProgress: (f) => alive.current && setImp({ f: base + f * (1 - base), label: 'Restoring…', cancellable: f < 0.85 }),
      });
      resetNotesIndex(); // search and backlinks are derived data: rebuilt from the restored tables on next use
      if (alive.current) { setDone(res); setParsed(null); }
      onBackedUp();
    } catch (e) {
      void usePlayer.getState().init();
      if (alive.current) setImpErr(isAbort(e) ? 'Import cancelled. Nothing was changed.' : `${msg(e)} Nothing was changed.`);
    } finally { if (alive.current) setImp(null); abort.current = null; }
  }

  async function onDeleteAll() {
    try {
      await flush();
      usePlayer.getState().dispose();
      await deleteAllData();
      location.reload();
    } catch (e) { setExpNote({ ok: false, text: msg(e) }); void usePlayer.getState().init(); }
  }

  const needType = mode === 'replace';
  const canImport = !!parsed && !!preview && !busy && (!needType || typed === 'REPLACE');

  /* ---------- delete-all view ---------- */
  if (view === 'delete') {
    return (
      <Dialog title="Delete all data" variant="center" onClose={close}
        footer={<>
          <button className="btn" onClick={() => setView('home')} disabled={busy}>Back</button>
          <button className="btn danger" disabled={busy || delTyped !== 'DELETE'} onClick={() => void onDeleteAll()}>Delete everything</button>
        </>}>
        <div className="dd">
          <p className="dd-warn">This removes every note, attachment, word, card, review, study log entry, setting and song from this browser. It cannot be undone.</p>
          <div className="dd-row">
            <button className="btn" disabled={busy} onClick={async () => { const ok = await exportAndSave({ music: false, label: 'Building backup…' }); if (ok) setDelBackedUp(true); }}>
              Download a backup first
            </button>
            {delBackedUp && <span className="dd-ok">Backup saved.</span>}
          </div>
          {exp && <Progress f={exp.f} label={exp.label} onCancel={() => abort.current?.abort()} />}
          {expNote && <p className={expNote.ok ? 'dd-ok' : 'dd-err'} role="status">{expNote.text}</p>}
          <label className="dd-type">Type <b>DELETE</b> to confirm
            <input value={delTyped} onChange={(e) => setDelTyped(e.target.value)} autoComplete="off" spellCheck={false} data-autofocus aria-label="Type DELETE to confirm" />
          </label>
        </div>
      </Dialog>
    );
  }

  /* ---------- main view ---------- */
  return (
    <Dialog title="Your data" variant="center" onClose={close}>
      <div className="dd">
        <section className="dd-sec">
          <h3>Backup status</h3>
          <p className="dd-line"><b>Last backup:</b> {lastBackupLabel(Date.now(), last)}</p>
          <StorageLine info={info} />
        </section>

        <section className="dd-sec">
          <h3>Export</h3>
          <p className="help">One .zip file with your notes, vocabulary, cards, review history, study log, settings and songs' details.</p>
          <label className="dd-check">
            <input type="checkbox" checked={includeMusic} onChange={(e) => setIncludeMusic(e.target.checked)} disabled={busy} />
            <span>Include music files</span>
          </label>
          <p className="help dd-size">
            {sizes ? <>About {formatBytes(sizes.withoutMusic)} without music, {formatBytes(sizes.withMusic)} with music.</> : 'Measuring size…'}
            {' '}Music is large and may be someone else's work, so it is off by default. Songs exported without audio show "Audio missing" after a restore.
          </p>
          {exp
            ? <Progress f={exp.f} label={exp.label} onCancel={() => abort.current?.abort()} />
            : (
              <div className="dd-row">
                <button className="btn primary" onClick={() => void onExport(false)} disabled={busy}><Icon name="download" />Download backup</button>
                {canPickFolder() && <button className="btn" onClick={() => void onExport(true)} disabled={busy}>Save to a folder…</button>}
              </div>
            )}
          {expNote && <p className={expNote.ok ? 'dd-ok' : 'dd-err'} role="status">{expNote.text}</p>}
        </section>

        <section className="dd-sec">
          <h3>Import</h3>
          <p className="help">Choose a backup made by this app. It is checked first; nothing is changed until you confirm.</p>
          <label className="btn dd-file">
            <Icon name="upload" />Choose backup file…
            <input type="file" accept=".zip,application/zip" hidden disabled={busy} onChange={(e) => { void onPick(e.target.files?.[0]); e.target.value = ''; }} aria-label="Choose backup file" />
          </label>
          {fileName && <span className="dd-fname">{fileName}</span>}
          {parsing && <p className="help" role="status">Checking the file…</p>}
          {impErr && <p className="dd-err" role="alert">{impErr}</p>}

          {done && (
            <div className="dd-done" role="status">
              <p><b>Import finished.</b> {Object.values(done.tables).reduce((s, t) => s + t.added, 0)} added, {Object.values(done.tables).reduce((s, t) => s + t.updated, 0)} updated, {Object.values(done.tables).reduce((s, t) => s + t.skipped, 0)} skipped.</p>
              <button className="btn primary" onClick={() => location.reload()}>Reload to show your data</button>
            </div>
          )}

          {preview && parsed && !done && (
            <div className="dd-preview">
              <p className="dd-meta">Made {fmtDate(preview.manifest.exportedAt)} · {formatBytes(preview.size)} · {preview.manifest.includesMusic ? 'with' : 'without'} music files</p>
              <fieldset className="dd-modes" disabled={busy}>
                <legend className="sr">Import mode</legend>
                <label className={'dd-mode' + (mode === 'merge' ? ' on' : '')}>
                  <input type="radio" name="mode" checked={mode === 'merge'} onChange={() => setMode('merge')} />
                  <span><b>Merge</b> (safe) Add what is missing. For the same item the newer edit wins. Nothing is deleted.</span>
                </label>
                <label className={'dd-mode' + (mode === 'replace' ? ' on' : '')}>
                  <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                  <span><b>Replace</b> Erase what is in this browser, then restore the backup. A safety backup of your current data is downloaded first.</span>
                </label>
              </fieldset>
              <table className="dd-table">
                <thead>{mode === 'merge'
                  ? <tr><th></th><th>In file</th><th>Add</th><th>Update</th><th>Skip</th></tr>
                  : <tr><th></th><th>In file</th><th>Now here</th></tr>}</thead>
                <tbody>
                  {ROWS.map(([t, label]) => {
                    const c = preview.tables[t];
                    if (!c.incoming && !preview.current[t]) return null;
                    return mode === 'merge'
                      ? <tr key={t}><th scope="row">{label}</th><td>{c.incoming}</td><td>{c.add}</td><td>{c.update}</td><td>{c.skip}</td></tr>
                      : <tr key={t}><th scope="row">{label}</th><td>{c.add}</td><td>{preview.current[t]}</td></tr>;
                  })}
                </tbody>
              </table>
              {preview.audioMissing > 0 && <p className="dd-note">{preview.audioMissing} song{preview.audioMissing > 1 ? 's' : ''} will show "Audio missing" until you attach the file in the player.</p>}
              {preview.warnings.map((w) => <p className="dd-note" key={w}>{w}</p>)}
              {needType && (
                <label className="dd-type">Type <b>REPLACE</b> to confirm
                  <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} aria-label="Type REPLACE to confirm" />
                </label>
              )}
              {imp
                ? <Progress f={imp.f} label={imp.label} onCancel={imp.cancellable ? () => abort.current?.abort() : undefined} />
                : <div className="dd-row"><button className={'btn ' + (needType ? 'danger' : 'primary')} disabled={!canImport} onClick={() => void onImport()}>{needType ? 'Replace my data' : 'Merge into my data'}</button></div>}
            </div>
          )}
        </section>

        <section className="dd-sec dd-danger">
          <h3>Start fresh</h3>
          <p className="help">Remove everything from this browser. You will be asked to save a backup first.</p>
          <button className="btn danger small" onClick={() => { setDelTyped(''); setDelBackedUp(false); setExpNote(null); setView('delete'); }} disabled={busy}>Delete all data…</button>
        </section>
      </div>
    </Dialog>
  );
}

function Progress({ f, label, onCancel }: { f: number; label: string; onCancel?: () => void }) {
  const pct = Math.round(f * 100);
  return (
    <div className="dd-prog" role="status">
      <div className="dd-prog-top"><span>{label}</span><span>{pct}%</span></div>
      <div className="dd-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
      {onCancel && <button className="btn small" onClick={onCancel}>Cancel</button>}
    </div>
  );
}

function StorageLine({ info }: { info: StorageInfo | null }) {
  if (!info) return null;
  const used = info.usage !== undefined && info.quota ? `${formatBytes(info.usage)} used of ${formatBytes(info.quota)} available. ` : '';
  const text = info.persisted === true
    ? 'Storage is protected: the browser will not clear your data on its own when space runs low.'
    : info.persisted === false
      ? 'Storage is not protected: the browser may clear your data if space runs low, or if you clear site data. Keep backups.'
      : 'This browser does not say whether storage is protected. Keep backups.';
  return <p className="dd-line"><b>Storage:</b> {used}{text}</p>;
}
