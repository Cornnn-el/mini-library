import { Icon } from '../../icons/Icon';
import { useMemo, useState } from 'react';
import { TRACKER } from '../../config';
import { Dialog } from '../shared/Dialog';
import { usePack } from '../../islands/store';
import { LANGUAGE_CHOICES, type LanguagePack } from '../../languages/packs';
import { CSV_COLUMNS, csvColumns, parseCsv, previewImport } from './csv';
import { useVocab } from './store';

const SAMPLE = `${CSV_COLUMNS.join(',')}\r\nTisch,noun,der,Tische,table,A1,home;furniture,Der Tisch ist groß.,The table is big.,\r\ngehen,verb,,,to go,A1,,Ich gehe nach Hause. | Wir gehen essen.,I go home. | We go to eat.,\r\n`;

/** A template file with one example row in the island's own language. */
function sampleFor(pack: LanguagePack): string {
  if (pack.id === 'de') return SAMPLE;
  const ex = LANGUAGE_CHOICES.find((l) => l.code === pack.code)?.example ?? (pack.id === 'topic' ? ['Mitochondria', 'Makes most of the cell\'s energy'] : ['word', 'meaning']);
  const row: Record<string, string> = { lemma: ex[0], type: 'other', meaning: ex[1], tags: pack.id === 'topic' ? 'biology' : 'basics' };
  const cols = csvColumns(pack);
  return `${cols.join(',')}\r\n${cols.map((c) => row[c] ?? '').join(',')}\r\n`;
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CsvDialog({ onClose }: { onClose: () => void }) {
  const pack = usePack();
  const noun = pack.id === 'topic' ? 'card' : 'word';
  const items = useVocab((s) => s.items);
  const importRows = useVocab((s) => s.importRows);
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [policy, setPolicy] = useState<'skip' | 'overwrite'>('skip');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');

  const preview = useMemo(() => (text === null ? null : previewImport(parseCsv(text), items, pack)), [text, items, pack]);
  const rows = preview?.rows ?? [];
  const bad = rows.filter((r) => r.errors.length).length;
  const dup = rows.filter((r) => r.duplicateOf).length;
  const willAdd = rows.filter((r) => !r.errors.length && !r.duplicateOf).length;
  const willOver = policy === 'overwrite' ? rows.filter((r) => !r.errors.length && r.duplicateOf && r.duplicateOf !== 'file').length : 0;

  const run = async () => {
    setBusy(true);
    const r = await importRows(rows, policy);
    setBusy(false);
    setResult(`Added ${r.added}, updated ${r.updated}, skipped ${r.skipped}.`);
    setText(null);
  };

  return (
    <Dialog title={`Import ${noun}s from CSV`} onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>{result ? 'Done' : 'Cancel'}</button>
        <button type="button" className="btn primary" disabled={busy || willAdd + willOver === 0} onClick={() => void run()}>
          Import {willAdd + willOver} {noun}{willAdd + willOver === 1 ? '' : 's'}
        </button>
      </>}>
      <div className="csv">
        <p className="help">Columns: <code>{csvColumns(pack).join(', ')}</code>. Only <code>lemma</code> and <code>meaning</code> are required{pack.id === 'topic' ? <> (<code>front</code> and <code>back</code> also work)</> : null}. Separate several tags with ; and several examples with |. Save the file as UTF-8.</p>
        <div className="csv-row">
          <label className="btn file-btn">Choose CSV file
            <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void f.text().then((t) => { setText(t); setFileName(f.name); setResult(''); });
              e.target.value = '';
            }} />
          </label>
          <button type="button" className="btn" onClick={() => download('vocab-template.csv', '﻿' + sampleFor(pack))}><Icon name="download" />Download template</button>
          {fileName && text !== null && <span className="help">{fileName}</span>}
        </div>
        {result && <p className="qa-note" role="status">{result}</p>}
        {preview?.fatal && <p className="qa-warn" role="alert">{preview.fatal}</p>}
        {preview && !preview.fatal && (
          <>
            <p role="status">{rows.length} rows: {willAdd} new, {dup} already in your list or repeated in the file, {bad} with errors (these are skipped).</p>
            <fieldset className="radios">
              <legend className="lbl">If a {noun} is already in your list</legend>
              <label><input type="radio" name="pol" checked={policy === 'skip'} onChange={() => setPolicy('skip')} /> Skip it</label>
              <label><input type="radio" name="pol" checked={policy === 'overwrite'} onChange={() => setPolicy('overwrite')} /> Overwrite it (keeps progress and files{pack.fields.grammar ? ' and verb details' : ''})</label>
            </fieldset>
            <div className="csv-tbl">
              <table>
                <thead><tr><th scope="col">Line</th><th scope="col">{pack.id === 'topic' ? 'Front' : 'Word'}</th><th scope="col">{pack.meaningLabel}</th><th scope="col">Result</th></tr></thead>
                <tbody>
                  {rows.slice(0, TRACKER.csvPreviewRows).map((r) => (
                    <tr key={r.line} className={r.errors.length ? 'bad' : r.duplicateOf ? 'dup' : ''}>
                      <td>{r.line}</td>
                      <td>{r.data ? `${r.data.article ?? ''} ${r.data.lemma}`.trim() : ''}</td>
                      <td>{r.data?.meaning ?? ''}</td>
                      <td>{r.errors.length ? r.errors.join('; ') : r.duplicateOf === 'file' ? 'Repeated in file, skipped' : r.duplicateOf ? (policy === 'skip' ? 'Duplicate, skipped' : 'Duplicate, overwrite') : 'New'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {rows.length > TRACKER.csvPreviewRows && <p className="help">Showing the first {TRACKER.csvPreviewRows} of {rows.length} rows. Errors in later rows are still skipped.</p>}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
