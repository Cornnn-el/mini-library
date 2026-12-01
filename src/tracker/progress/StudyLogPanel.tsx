import { useState } from 'react';
import type { StudyLogRow } from '../../db/db';
import { activeIslandId } from '../../islands/store';
import { ConfirmDialog } from '../shared/Dialog';
import { GermanField } from '../shared/GermanField';
import { addLog, deleteLog } from './repo';
import { LOG_CATEGORIES, validateLog, type LogForm } from './studyLog';

/** Manual study log: things done outside the app (a class, a podcast, a textbook). They count for the streak. */
export function StudyLogPanel({ log, today, onChange }: { log: StudyLogRow[]; today: string; onChange: () => void }) {
  const blank = (): LogForm => ({ date: today, minutes: '', category: '', note: '', resource: '' });
  const [f, setF] = useState<LogForm>(blank);
  const [errors, setErrors] = useState<string[]>([]);
  const [del, setDel] = useState<StudyLogRow | null>(null);
  const set = (p: Partial<LogForm>) => setF((x) => ({ ...x, ...p }));

  const submit = async () => {
    const r = validateLog(f, today, crypto.randomUUID(), activeIslandId());
    setErrors(r.errors);
    if (!r.row) return;
    await addLog(r.row);
    setF(blank());
    onChange();
  };

  return (
    <section className="pg-card" aria-labelledby="log-h">
      <h3 id="log-h">Study log</h3>
      <p className="help">Add study you did outside this app. A day with a log entry counts for your streak.</p>
      <form className="log-form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {errors.length > 0 && <ul className="errs" role="alert">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
        <div className="log-grid">
          <label className="sel"><span className="lbl">Date</span><input className="num" type="date" value={f.date} max={today} onChange={(e) => set({ date: e.target.value })} /></label>
          <label className="sel"><span className="lbl">Minutes</span><input className="num" type="number" min={1} max={1440} value={f.minutes} onChange={(e) => set({ minutes: e.target.value })} /></label>
          <label className="sel"><span className="lbl">Category</span>
            <select value={f.category} onChange={(e) => set({ category: e.target.value })}><option value="">Not set</option>{LOG_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
          <GermanField label="Resource (book, app, class)" lang="en" value={f.resource} onChange={(v) => set({ resource: v })} />
          <GermanField label="Note" lang="en" value={f.note} onChange={(v) => set({ note: v })} />
        </div>
        <button type="submit" className="btn primary">Add to log</button>
      </form>
      {log.length === 0 ? <p className="help">Nothing logged yet.</p> : (
        <div className="tbl-wrap"><table className="pg-table log-table">
          <caption className="sr-only">Study log entries, newest first</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Min</th><th scope="col">Category</th><th scope="col">Details</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {log.slice(0, 60).map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.date}</th><td>{r.minutes ?? ''}</td>
                <td>{LOG_CATEGORIES.find((c) => c.id === r.category)?.label ?? ''}</td>
                <td lang="de">{[r.resource, r.note].filter(Boolean).join(': ')}</td>
                <td><button type="button" className="btn small" onClick={() => setDel(r)} aria-label={`Delete entry from ${r.date}`}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {del && <ConfirmDialog title="Delete this entry?" confirmLabel="Delete entry" message={`The ${del.date} entry${del.minutes ? ` (${del.minutes} min)` : ''} will be removed. This cannot be undone.`}
        onCancel={() => setDel(null)} onConfirm={() => void deleteLog(del.id).then(() => { setDel(null); onChange(); })} />}
    </section>
  );
}
