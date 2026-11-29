import { useMemo, useRef, useState } from 'react';
import { useVocab } from './store';
import { GermanField } from '../shared/GermanField';
import { draftFromParsed, findDuplicates, vocabFromDraft } from './model';
import { parseGerman } from './parse';

/** Two fields, Enter saves. Focus goes back to the German field for the next word. */
export function QuickAdd({ onDetails }: { onDetails: (german: string, meaning: string) => void }) {
  const items = useVocab((s) => s.items);
  const save = useVocab((s) => s.save);
  const [de, setDe] = useState('');
  const [mean, setMean] = useState('');
  const [asVerb, setAsVerb] = useState(false);
  const [confirmDup, setConfirmDup] = useState(false);
  const [flash, setFlash] = useState('');
  const first = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  const parsed = useMemo(() => parseGerman(de), [de]);
  const type = asVerb ? 'verb' : parsed?.type ?? 'other';
  const dupes = useMemo(() => (parsed ? findDuplicates(items, parsed.lemma, type) : []), [items, parsed, type]);

  const reset = () => { setDe(''); setMean(''); setAsVerb(false); setConfirmDup(false); first.current?.focus(); };

  const submit = async () => {
    if (!parsed) { first.current?.focus(); return; }
    if (!mean.trim()) { setFlash('Add a meaning first.'); return; }
    if (dupes.length && !confirmDup) { setConfirmDup(true); return; }
    await save(vocabFromDraft(draftFromParsed(parsed, mean, asVerb)));
    setFlash(`Saved "${parsed.article ? parsed.article + ' ' : ''}${parsed.lemma}".`);
    reset();
  };

  const onText = (set: (v: string) => void) => (v: string) => { set(v); setConfirmDup(false); setFlash(''); };

  return (
    <form className="qa" onSubmit={(e) => { e.preventDefault(); void submit(); }} aria-label="Quick add word">
      <div className="qa-fields">
        <GermanField label="German" value={de} onChange={(v) => { onText(setDe)(v); setAsVerb(false); }} inputRef={first}
          placeholder="e.g. der Tisch, gehen" onEnter={(e) => { e.preventDefault(); void submit(); }} />
        <GermanField label="Meaning" lang="en" value={mean} onChange={onText(setMean)} placeholder="e.g. table"
          onEnter={(e) => { e.preventDefault(); void submit(); }} />
        <div className="qa-actions">
          <button type="submit" className="btn primary">Add</button>
          <button type="button" className="btn" onClick={() => onDetails(de, mean)}>More details…</button>
        </div>
      </div>
      <div className="qa-notes" aria-live="polite">
        {parsed?.suggestVerb && !asVerb && (
          <button type="button" className="chip" onClick={() => setAsVerb(true)}>Save "{parsed.lemma}" as a verb?</button>
        )}
        {asVerb && <button type="button" className="chip on" onClick={() => setAsVerb(false)}>Saving as verb ✓ (click to undo)</button>}
        {parsed?.article && <span className="qa-note">Noun with article <b className={`art-t art-${parsed.article}`}>{parsed.article}</b>, saved as {parsed.lemma}.</span>}
        {dupes.length > 0 && (
          <span className="qa-warn" role="alert">
            {confirmDup ? 'Already in your list. Press Enter again to add it anyway.' : `"${parsed?.lemma}" is already in your list.`}
          </span>
        )}
        {flash && <span className="qa-note">{flash}</span>}
      </div>
    </form>
  );
}
