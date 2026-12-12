import { Icon } from '../../icons/Icon';
import { usePack } from '../../islands/store';
import { GermanField } from '../shared/GermanField';
import { hasCloze } from './cards';
import type { Draft } from './model';

export function ExamplesEditor({ examples, onChange }: { examples: Draft['examples']; onChange: (e: Draft['examples']) => void }) {
  const pack = usePack();
  const topic = pack.id === 'topic';
  const set = (i: number, patch: Partial<Draft['examples'][number]>) => onChange(examples.map((e, k) => (k === i ? { ...e, ...patch } : e)));
  return (
    <div className="ex">
      <p className="help">Select the word to hide, then press <b>{'{{ }}'}</b>. A sentence with a hidden word becomes a fill-in-the-blank card.</p>
      {examples.map((e, i) => (
        <div className="ex-row" key={i}>
          <div className="ex-fields">
            <GermanField label={topic ? `Example ${i + 1}` : `Example ${i + 1} (${pack.label})`} cloze multiline value={e.de} onChange={(v) => set(i, { de: v })} placeholder={pack.id === 'de' ? 'Ich {{gehe}} nach Hause.' : 'A sentence with a {{hidden}} word.'} />
            <GermanField label={topic ? `Example ${i + 1} explanation (optional)` : `Example ${i + 1} translation (optional)`} lang="en" value={e.tr} onChange={(v) => set(i, { tr: v })} placeholder={pack.id === 'de' ? 'I am going home.' : 'Meaning in English'} />
            {hasCloze(e.de) && <span className="qa-note">Makes a fill-in-the-blank card.</span>}
          </div>
          <button type="button" className="btn small" onClick={() => onChange(examples.filter((_, k) => k !== i))} aria-label={`Remove example ${i + 1}`}>Remove</button>
        </div>
      ))}
      <button type="button" className="btn small" onClick={() => onChange([...examples, { de: '', tr: '' }])}><Icon name="plus" />Add example</button>
    </div>
  );
}
