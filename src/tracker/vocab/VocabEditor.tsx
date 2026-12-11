import { useMemo, useRef, useState } from 'react';
import type { Article, VocabRow } from '../../db/db';
import { deleteFileIds } from '../../db/files';
import { usePack } from '../../islands/store';
import { ConfirmDialog, Dialog } from '../shared/Dialog';
import { GermanField } from '../shared/GermanField';
import { SpeakerButton } from '../shared/SpeakerButton';
import { ARTICLES, LEVELS, REGISTERS, VOCAB_TYPES } from '../shared/constants';
import { ExamplesEditor } from './ExamplesEditor';
import { MediaFields } from './MediaFields';
import { TagInput } from './TagInput';
import { TypeFields } from './TypeFields';
import { draftFromVocab, emptyDraft, findDuplicates, validateDraft, vocabFromDraft, type Draft } from './model';
import { MentionedIn } from '../../notes/Backlinks';
import { openPage } from '../../notes/nav';
import { useVocab } from './store';

interface Props {
  /** Existing word to edit, or null to create a new one from `seed`. */
  word: VocabRow | null;
  seed?: Draft;
  onClose: () => void;
}

export function VocabEditor({ word, seed, onClose }: Props) {
  const pack = usePack();
  const topic = pack.id === 'topic';
  const items = useVocab((s) => s.items);
  const save = useVocab((s) => s.save);
  const remove = useVocab((s) => s.remove);
  const [d, setD] = useState<Draft>(() => (word ? draftFromVocab(word) : seed ?? emptyDraft()));
  const [errors, setErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const created = useRef<string[]>([]); // files added in this session
  const initial = useRef(JSON.stringify(d));
  const allTags = useMemo(() => [...new Set(items.flatMap((v) => v.tags))].sort(), [items]);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const dirty = () => JSON.stringify(d) !== initial.current;

  const dupes = findDuplicates(items.filter((v) => v.id !== word?.id), d.lemma, d.type);

  /** Files added but not kept, and files replaced, are deleted so nothing is orphaned. */
  const cleanup = async (keepFinal: boolean) => {
    const keep = keepFinal ? [d.imageFileId, d.audioFileId] : [word?.imageFileId, word?.audioFileId];
    const drop = [...created.current, ...(keepFinal ? [word?.imageFileId, word?.audioFileId] : [])].filter((id) => id && !keep.includes(id));
    await deleteFileIds(drop);
  };

  const close = () => { if (dirty()) { setConfirmClose(true); return; } void cleanup(false).then(onClose); };
  const discard = () => void cleanup(false).then(onClose);
  const goPage = (id: string) => void cleanup(false).then(() => { onClose(); openPage(id); });

  const submit = async () => {
    const errs = validateDraft(d, pack);
    setErrors(errs);
    if (errs.length) return;
    await save(vocabFromDraft(d, word ?? undefined, undefined, undefined, undefined, pack));
    await cleanup(true);
    onClose();
  };

  const grammarOpen = d.type === 'verb' || d.type === 'adjective' || d.type === 'preposition';

  return (
    <>
      <Dialog
        title={(word ? 'Edit ' : 'Add ') + (topic ? 'card' : 'word')}
        onClose={close}
        footer={<>
          {word && <button type="button" className="btn danger left" onClick={() => setConfirmDelete(true)}>Delete…</button>}
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button type="submit" form="vocab-form" className="btn primary">Save</button>
        </>}
      >
        <form id="vocab-form" className="ed" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {errors.length > 0 && <ul className="errs" role="alert">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
          <div className="ed-top">
            <GermanField label={pack.termLabel} required value={d.lemma} onChange={(v) => set({ lemma: v })} />
            {pack.tts && <SpeakerButton word={{ lemma: d.lemma, type: d.type, article: d.article || undefined, audioFileId: d.audioFileId }} />}
          </div>
          {pack.fields.reading && <GermanField label="Reading (optional)" lang="en" value={d.reading} onChange={(v) => set({ reading: v })} placeholder="e.g. taberu, たべる, nǐ hǎo" />}
          {dupes.length > 0 && <p className="qa-warn" role="status">You already have "{d.lemma}" in your list.</p>}
          <GermanField label={pack.meaningLabel} lang="en" value={d.meaning} onChange={(v) => set({ meaning: v })} />
          {(pack.types.length > 0 || pack.fields.level) && (
            <div className="grid2">
              {pack.types.length > 0 && (
                <label className="sel"><span className="lbl">Type</span>
                  <select value={d.type} onChange={(e) => set({ type: e.target.value as Draft['type'] })}>
                    {VOCAB_TYPES.filter((t) => pack.types.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                </label>
              )}
              {pack.fields.level && (
                <label className="sel"><span className="lbl">Level</span>
                  <select value={d.level} onChange={(e) => set({ level: e.target.value as Draft['level'] })}>
                    <option value="">Not set</option>{LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}
          {pack.fields.register && (
            <label className="sel"><span className="lbl">Register (optional)</span>
              <select value={d.register} onChange={(e) => set({ register: e.target.value as Draft['register'] })}>
                <option value="">Not set</option>{REGISTERS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </select>
            </label>
          )}
          {d.type === 'noun' && pack.fields.article && (
            <div className="grid2">
              <fieldset className="radios art-pick">
                <legend className="lbl">Article</legend>
                {ARTICLES.map((a) => (
                  <label key={a} className={`art art-${a}` + (d.article === a ? ' on' : '')}>
                    <input type="radio" name="article" checked={d.article === a} onChange={() => set({ article: a as Article })} /> {a}
                  </label>
                ))}
                <button type="button" className="btn small" onClick={() => set({ article: '' })} disabled={!d.article}>None</button>
              </fieldset>
              <GermanField label="Plural (e.g. Tische)" value={d.plural} onChange={(v) => set({ plural: v })} />
            </div>
          )}
          {pack.fields.grammar && <details className="disc" open={grammarOpen}><summary>Grammar details</summary><TypeFields d={d} set={set} /></details>}
          <details className="disc" open={d.examples.length > 0}><summary>Examples{d.examples.length ? ` (${d.examples.length})` : ''}</summary>
            <ExamplesEditor examples={d.examples} onChange={(examples) => set({ examples })} /></details>
          <details className="disc" open={d.tags.length > 0 || !!d.notes}><summary>Tags and notes</summary>
            <TagInput tags={d.tags} onChange={(tags) => set({ tags })} all={allTags} />
            <div className="gf"><label htmlFor="notes" className="lbl">Notes</label>
              <textarea id="notes" rows={3} value={d.notes} onChange={(e) => set({ notes: e.target.value })} spellCheck={false} /></div></details>
          <details className="disc" open={!!d.imageFileId || !!d.audioFileId}><summary>{pack.tts || !topic ? 'Picture and audio' : 'Picture'}</summary>
            <MediaFields imageId={d.imageFileId} audioId={d.audioFileId} onImage={(id) => set({ imageFileId: id })} onAudio={(id) => set({ audioFileId: id })} onCreated={(id) => created.current.push(id)} noAudio={topic} /></details>
          {word && <MentionedIn wordId={word.id} islandId={word.islandId} disabled={dirty()} onOpen={goPage} />}
          <label className="check"><input type="checkbox" checked={d.suspended} onChange={(e) => set({ suspended: e.target.checked })} /> Suspend this {topic ? 'card' : 'word'} (hide it from study)</label>
        </form>
      </Dialog>
      {confirmDelete && word && (
        <ConfirmDialog title={`Delete this ${topic ? 'card' : 'word'}?`} confirmLabel={`Delete ${topic ? 'card' : 'word'}`}
          message={<>"{word.lemma}" and its {topic ? 'review ' : ''}cards and attached files will be removed. Your past review history is kept. This cannot be undone.</>}
          onCancel={() => setConfirmDelete(false)} onConfirm={() => void remove(word).then(onClose)} />
      )}
      {confirmClose && (
        <ConfirmDialog title="Discard changes?" confirmLabel="Discard" message="You have unsaved changes to this word."
          onCancel={() => setConfirmClose(false)} onConfirm={discard} />
      )}
    </>
  );
}
