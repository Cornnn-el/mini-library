import { GermanField } from '../shared/GermanField';
import { hasCloze } from './cards';
import type { Draft } from './model';

export function ExamplesEditor({ examples, onChange }: { examples: Draft['examples']; onChange: (e: Draft['examples']) => void }) {
  const set = (i: number, patch: Partial<Draft['examples'][number]>) => onChange(examples.map((e, k) => (k === i ? { ...e, ...patch } : e)));
  return (
    <div className="ex">
      <p className="help">Select the word to hide, then press <b>{'{{ }}'}</b>. A sentence with a hidden word becomes a fill-in-the-blank card.</p>
      {examples.map((e, i) => (
        <div className="ex-row" key={i}>
          <div className="ex-fields">
            <GermanField label={`Example ${i + 1} (German)`} cloze multiline value={e.de} onChange={(v) => set(i, { de: v })} placeholder="Ich {{gehe}} nach Hause." />
            <GermanField label={`Example ${i + 1} translation (optional)`} lang="en" value={e.tr} onChange={(v) => set(i, { tr: v })} placeholder="I am going home." />
            {hasCloze(e.de) && <span className="qa-note">Makes a fill-in-the-blank card.</span>}
          </div>
          <button type="button" className="btn small" onClick={() => onChange(examples.filter((_, k) => k !== i))} aria-label={`Remove example ${i + 1}`}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn small" onClick={() => onChange([...examples, { de: '', tr: '' }])}>+ Add example</button>
    </div>
  );
}
