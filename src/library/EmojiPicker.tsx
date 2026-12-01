import { useState } from 'react';
import { Dialog } from '../tracker/shared/Dialog';
import '../tracker/shared/shared.css';

/** A small curated set. Anything else can be typed or pasted into the field. */
export const ICONS = ['📄', '📝', '📚', '📖', '📓', '🗒️', '📌', '⭐', '💡', '🎯', '✅', '❓', '🗣️', '🎧', '🎬', '🎵', '✏️', '🔤', '🧠', '🌱', '🌍', '🏠', '🍜', '🍞', '☕', '🚆', '🏯', '⛩️', '🌸', '🍣', '🌊', '☀️', '🔬', '🧪', '🧮', '💻', '🎨', '📐', '🏛️', '⚖️'];

export function EmojiPicker({ current, onPick, onClose }: { current?: string; onPick: (emoji: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const apply = (e: string) => { onPick(e); onClose(); };
  return (
    <Dialog variant="small" title="Page icon" onClose={onClose}
      footer={<>
        {current && <button type="button" className="btn left" onClick={() => apply('')}>Remove icon</button>}
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </>}>
      <div className="emo-grid" role="group" aria-label="Icons">
        {ICONS.map((e) => <button key={e} type="button" className={'emo' + (e === current ? ' on' : '')} aria-label={`Use ${e}`} onClick={() => apply(e)}>{e}</button>)}
      </div>
      <form className="emo-own" onSubmit={(ev) => { ev.preventDefault(); if (text.trim()) apply(text); }}>
        <label className="gf"><span className="lbl">Or type any emoji or letter</span>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={4} placeholder="e.g. 🦊" /></label>
        <button type="submit" className="btn small" disabled={!text.trim()}>Use</button>
      </form>
    </Dialog>
  );
}
