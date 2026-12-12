import { Icon } from '../../icons/Icon';
import { useEffect, useRef, useState } from 'react';
import { useIslands, usePack } from '../../islands/store';
import { REVIEW } from '../../config';
import type { SettingsRow } from '../../db/db';
import { useEscLayer } from '../shared/useEscLayer';
import { HintToast } from '../shared/HintToast';
import { CardView, type Outcome } from './CardView';
import { RatingBar } from './RatingBar';
import { cardSpec } from './answer';
import type { Rating } from './scheduler';
import { useSession, type Source } from './useSession';

interface Props { source: Source; settings: SettingsRow; onExit: () => void }

/** One card at a time: front, answer, rate. Keys: Space/Enter, 1-4, Z to undo, Esc to stop. */
export function StudySession({ source, settings, onExit }: Props) {
  const pack = usePack();
  const s = useSession(source, settings);
  const [outcome, setOutcome] = useState<Outcome | null>(null); // null = front side
  const revealedAt = useRef(0);
  useEscLayer(true, onExit);

  // Islands cannot be switched while cards are on screen (the island panel reads this flag).
  const setReviewActive = useIslands((x) => x.setReviewActive);
  useEffect(() => { setReviewActive(!s.finished); return () => setReviewActive(false); }, [s.finished, setReviewActive]);

  const reveal = (o: Outcome) => { revealedAt.current = Date.now(); setOutcome(o); };
  const suggested: Rating = outcome && outcome.ok === false ? 1 : 3;
  const rate = async (r: Rating) => { const ok = outcome?.ok; setOutcome(null); await s.answer(r, ok ?? r >= 3); };
  const undo = async () => { setOutcome(null); await s.undoLast(); };

  const spec = s.current && s.vocab ? cardSpec(s.current, s.vocab, pack) : null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !spec) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select')) return; // typing: the field handles its own keys
      const key = e.key.toLowerCase();
      if (key === 'z') { e.preventDefault(); void undo(); return; }
      const onButton = !!t.closest('button');
      const confirm = (key === ' ' || key === 'enter') && !onButton;

      if (!outcome) {
        if (spec.mode === 'flip' && confirm) { e.preventDefault(); reveal({ ok: null }); }
        if (spec.mode === 'article' && ['1', '2', '3'].includes(key)) {
          e.preventDefault();
          const pick = (['der', 'die', 'das'] as const)[Number(key) - 1];
          reveal({ ok: pick === spec.answer, picked: pick });
        }
        return;
      }
      if (Date.now() - revealedAt.current < REVIEW.ratingGuardMs) return; // double-press protection
      const free = !s.scheduled;
      if (['1', '2', '3', '4'].includes(key) && (!free || key === '1' || key === '3')) { e.preventDefault(); void rate(Number(key) as Rating); }
      else if (confirm) { e.preventDefault(); void rate(suggested); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  if (!s.ready) return <p className="help pad">Loading cards…</p>;
  if (s.finished) return <Summary s={s} onExit={onExit} />;
  if (!s.current || !s.vocab || !spec) return null;

  const rem = s.remaining;
  return (
    <section className="ss" aria-label="Study session">
      <div className="ss-top">
        <button type="button" className="btn small" onClick={onExit}><Icon name="chevron-left" /> Stop <kbd>Esc</kbd></button>
        <p className="ss-count" aria-live="polite">
          {s.scheduled
            ? <><span className="c-new">New {rem.new}</span><span className="c-learn">Learning {rem.learning}</span><span className="c-rev">Review {rem.review}</span></>
            : <>{s.total - s.left + 1} of {s.total}</>}
        </p>
        <button type="button" className="btn small" onClick={() => void undo()} disabled={!s.canUndo}>Undo <kbd>Z</kbd></button>
      </div>
      <CardView key={s.current.id + ':' + s.tally.answered} card={s.current} vocab={s.vocab} spec={spec} settings={settings}
        outcome={outcome} onReveal={reveal} />
      {outcome && (
        <RatingBar scheduled={s.scheduled} suggested={suggested} labels={s.preview} onRate={(r) => void rate(r)} />
      )}
      <HintToast />
    </section>
  );
}

function Summary({ s, onExit }: { s: ReturnType<typeof useSession>; onExit: () => void }) {
  const t = s.tally;
  const pct = t.answered ? Math.round((t.correct / t.answered) * 100) : 0;
  const min = Math.max(1, Math.round(t.ms / 60_000));
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus(), []);
  return (
    <section className="ss sum" aria-label="Session complete">
      <h2>{t.answered ? 'Session complete' : 'Nothing to study'}</h2>
      {t.answered > 0 && (
        <>
          <p>{t.answered} answers, {pct}% passed, about {min} min.</p>
          <p className="help">Again {t.byRating[1]} · Hard {t.byRating[2]} · Good {t.byRating[3]} · Easy {t.byRating[4]}</p>
        </>
      )}
      {s.scheduled && <p className="help">Cards due later today or tomorrow will show up on the Review page.</p>}
      <button type="button" className="btn primary" ref={btn} onClick={onExit}>Back to Review</button>
    </section>
  );
}
