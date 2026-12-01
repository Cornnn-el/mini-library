import { useEffect, useMemo, useState } from 'react';
import { REVIEW } from '../../config';
import type { CardKind, CardRow } from '../../db/db';
import { usePack } from '../../islands/store';
import type { LanguagePack } from '../../languages/packs';
import { Dialog } from '../shared/Dialog';
import { LEVELS, VOCAB_TYPES } from '../shared/constants';
import { DEFAULT_FILTERS, filterVocab } from '../vocab/search';
import { useVocab } from '../vocab/store';
import { freeCards } from './repo';

/** Card types the island can have, named for what the learner does. */
function kindsFor(pack: LanguagePack): { id: CardKind; label: string }[] {
  const topic = pack.id === 'topic';
  const all: { id: CardKind; label: string }[] = [
    { id: 'recognition', label: topic ? 'Front to back' : `${pack.label} to meaning` },
    { id: 'production', label: topic ? 'Back to front (reverse)' : `Meaning to ${pack.label} (typed)` },
    { id: 'article', label: 'Articles' }, { id: 'cloze', label: 'Fill the gap' },
  ];
  return all.filter((k) => pack.cardKinds.includes(k.id));
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/** Pick what to practice. Free practice never changes the schedule. */
export function FreeDialog({ onStart, onClose }: { onStart: (cards: CardRow[]) => void; onClose: () => void }) {
  const pack = usePack();
  const KINDS = useMemo(() => kindsFor(pack), [pack]);
  const { items, load, loaded } = useVocab();
  const [tag, setTag] = useState('');
  const [level, setLevel] = useState('');
  const [type, setType] = useState('');
  const [kinds, setKinds] = useState<CardKind[]>(() => [...pack.cardKinds]);
  const [size, setSize] = useState<number>(20);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (!loaded) void load(); }, [loaded, load]);

  const tags = useMemo(() => [...new Set(items.flatMap((v) => v.tags))].sort(), [items]);
  const words = useMemo(
    () => filterVocab(items, {}, { ...DEFAULT_FILTERS, tag, level: level as never, type: type as never }),
    [items, tag, level, type],
  );

  const start = async () => {
    const pool = await freeCards(words.map((w) => w.id), kinds);
    if (!pool.length) { setMsg('No cards match. Try other filters or card types.'); return; }
    const picked = shuffle(pool);
    onStart(size ? picked.slice(0, size) : picked);
  };

  return (
    <Dialog title="Free practice" onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="submit" form="fp-form" className="btn primary" disabled={!kinds.length || !words.length}>Start</button>
      </>}>
      <form id="fp-form" className="ed" onSubmit={(e) => { e.preventDefault(); void start(); }}>
        <p className="help">Practice any {pack.id === 'topic' ? 'cards' : 'words'} you like, in any order. Your review schedule stays exactly as it is.</p>
        <div className="grid3">
          <label className="sel"><span className="lbl">Tag</span>
            <select value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All</option>{tags.map((t) => <option key={t}>{t}</option>)}</select></label>
          {pack.fields.level && <label className="sel"><span className="lbl">Level</span>
            <select value={level} onChange={(e) => setLevel(e.target.value)}><option value="">All</option>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>}
          {pack.types.length > 0 && <label className="sel"><span className="lbl">Type</span>
            <select value={type} onChange={(e) => setType(e.target.value)}><option value="">All</option>{VOCAB_TYPES.filter((t) => pack.types.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>}
        </div>
        <fieldset className="checks">
          <legend className="lbl">Card types</legend>
          {KINDS.map((k) => (
            <label key={k.id}><input type="checkbox" checked={kinds.includes(k.id)}
              onChange={(e) => setKinds((p) => (e.target.checked ? [...p, k.id] : p.filter((x) => x !== k.id)))} /> {k.label}</label>
          ))}
        </fieldset>
        <label className="sel"><span className="lbl">Number of cards</span>
          <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {REVIEW.freeSizes.map((n) => <option key={n} value={n}>{n === 0 ? 'All matching cards' : n}</option>)}
          </select></label>
        <p className="help" role="status">{words.length} matching word{words.length === 1 ? '' : 's'}.</p>
        {msg && <p className="qa-warn" role="alert">{msg}</p>}
      </form>
    </Dialog>
  );
}
