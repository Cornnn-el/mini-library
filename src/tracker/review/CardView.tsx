import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CardRow, SettingsRow, VocabRow } from '../../db/db';
import { usePack } from '../../islands/store';
import type { LanguagePack } from '../../languages/packs';
import { ArticleBadge } from '../shared/ArticleBadge';
import { RegisterBadge } from '../shared/RegisterBadge';
import { SpeakerButton } from '../shared/SpeakerButton';
import { typeLabel } from '../shared/constants';
import { GermanField } from '../shared/GermanField';
import { useFileUrl } from '../shared/useFileUrl';
import { checkAnswer, type AnswerCheck, type CardSpec } from './answer';

/** What the learner did on the front. ok === null: self-rated card, nothing to check. */
export interface Outcome { ok: boolean | null; picked?: string; checks?: AnswerCheck[]; typed?: string[]; skipped?: boolean }

interface Props {
  card: CardRow; vocab: VocabRow; spec: CardSpec; settings: SettingsRow;
  outcome: Outcome | null; onReveal: (o: Outcome) => void;
}

function kindLabel(kind: CardRow['kind'], pack: LanguagePack): string {
  if (kind === 'production') return pack.id === 'topic' ? 'Reverse' : `Write it in ${pack.label}`;
  return { recognition: 'Meaning', production: '', article: 'Which article?', cloze: 'Fill the gap' }[kind];
}

export function CardView({ card, vocab: v, spec, settings, outcome, onReveal }: Props) {
  const pack = usePack();
  const back = outcome !== null;
  const img = useFileUrl(back ? v.imageFileId : undefined);
  const word = { lemma: v.lemma, type: v.type, article: v.article, audioFileId: v.audioFileId };
  // Auto-play only on the side where the word in the island's language first appears.
  const autoOn = settings.autoplayAudio && !!pack.tts && ((card.kind === 'recognition' && !back) || (card.kind !== 'recognition' && back && card.kind !== 'cloze'));

  return (
    <article className={'cv' + (back ? ' back' : '')} aria-label="Card">
      <header className="cv-head">
        <span className="pill kind">{kindLabel(card.kind, pack)}</span>
        {pack.types.length > 0 && <span className="pill">{typeLabel(v.type)}</span>}
        {v.level && <span className="pill lvl">{v.level}</span>}
        <RegisterBadge register={v.register} />
      </header>

      <div className="cv-body">
        {!back && <Front card={card} v={v} spec={spec} settings={settings} onReveal={onReveal} />}
        {back && <Back card={card} v={v} spec={spec} outcome={outcome} />}
      </div>

      {back && (
        <>
          {(v.examples.length > 0 && card.kind !== 'cloze') && (
            <p className="cv-ex"><span lang={pack.code || undefined}>{v.examples[0].de.replace(/\{\{([^{}|]+)(?:\|[^{}]*)?\}\}/g, '$1')}</span>{v.examples[0].tr && <em> {v.examples[0].tr}</em>}</p>
          )}
          {v.notes && <p className="cv-notes">{v.notes}</p>}
          {img && <img className="cv-img" src={img} alt="Attached to this item" />}
        </>
      )}
      <div className="cv-speak">{(card.kind !== 'cloze' || back) && <SpeakerButton key={autoOn ? 'auto' : 'manual'} word={word} autoPlay={autoOn} />}</div>
    </article>
  );
}

/** The word as a heading, with the article colored when shown (German only). */
function Word({ v, article = true }: { v: VocabRow; article?: boolean }) {
  const pack = usePack();
  return (
    <p className="cv-word" lang={pack.code || undefined}>
      {article && pack.fields.article && <ArticleBadge article={v.article} />} <span>{v.lemma}</span>
      {v.reading && <span className="cv-plural"> ({v.reading})</span>}
      {article && v.plural && <span className="cv-plural"> (pl. {v.plural})</span>}
    </p>
  );
}

function Front({ card, v, spec, settings, onReveal }: Omit<Props, 'outcome' | 'vocab'> & { v: VocabRow }) {
  const pack = usePack();
  if (spec.mode === 'flip') {
    return (
      <>
        {card.kind === 'recognition' ? <Word v={v} article={false} /> : <p className="cv-word">{v.meaning}</p>}
        <button type="button" className="btn primary" onClick={() => onReveal({ ok: null })}>Show answer <kbd>Space</kbd></button>
      </>
    );
  }
  if (spec.mode === 'article') {
    return (
      <>
        <Word v={v} article={false} />
        <p className="cv-sub">{v.meaning}</p>
        <div className="art-btns" role="group" aria-label="Choose the article">
          {(['der', 'die', 'das'] as const).map((a, i) => (
            <button key={a} type="button" className={`art art-${a} art-big`} onClick={() => onReveal({ ok: a === spec.answer, picked: a })} aria-keyshortcuts={String(i + 1)}>
              {a} <kbd>{i + 1}</kbd>
            </button>
          ))}
        </div>
      </>
    );
  }
  if (spec.mode === 'type') {
    return (
      <TypedForm count={1} lenient={settings.lenientUmlaut} mode={pack.compare} accepts={[spec.accept]} onReveal={onReveal}
        render={(fields) => (<><p className="cv-word">{v.meaning}</p>{pack.fields.article && v.type === 'noun' && <p className="cv-sub">Include the article if you know it.</p>}{fields}</>)}
        labels={[`Your answer in ${pack.label}`]} />
    );
  }
  // cloze
  return <ClozeFront spec={spec} v={v} lenient={settings.lenientUmlaut} onReveal={onReveal} />;
}

/** One or more answer boxes. Enter moves on; Enter on the last box checks. Empty Enter just shows the answer. */
function TypedForm({ count, lenient, mode, accepts, onReveal, render, labels }: {
  count: number; lenient: boolean; mode: LanguagePack['compare']; accepts: string[][]; onReveal: (o: Outcome) => void; labels: string[];
  render: (fields: ReactNode) => ReactNode;
}) {
  const [vals, setVals] = useState<string[]>(() => Array(count).fill(''));
  const first = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  useEffect(() => { first.current?.focus(); }, []);

  const submit = () => {
    if (vals.every((x) => !x.trim())) { onReveal({ ok: false, skipped: true, typed: vals, checks: [] }); return; }
    const checks = vals.map((x, i) => checkAnswer(x, accepts[i], lenient, mode));
    onReveal({ ok: checks.every((c) => c.ok), checks, typed: vals });
  };

  const fields = (
    <form className="cv-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      {vals.map((val, i) => (
        <GermanField key={i} label={labels[i]} value={val} inputRef={i === 0 ? first : undefined}
          onChange={(x) => setVals((p) => p.map((y, k) => (k === i ? x : y)))} onEnter={() => undefined} />
      ))}
      <div className="cv-actions">
        <button type="submit" className="btn primary">{vals.every((x) => !x.trim()) ? 'Show answer' : 'Check'} <kbd>Enter</kbd></button>
      </div>
    </form>
  );
  return <>{render(fields)}</>;
}

function ClozeFront({ spec, v, lenient, onReveal }: { spec: Extract<CardSpec, { mode: 'cloze' }>; v: VocabRow; lenient: boolean; onReveal: (o: Outcome) => void }) {
  const pack = usePack();
  const [vals, setVals] = useState<string[]>(() => Array(spec.blanks.length).fill(''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => { refs.current[0]?.focus(); }, []);
  let bi = -1;

  const submit = () => {
    if (vals.every((x) => !x.trim())) { onReveal({ ok: false, skipped: true, typed: vals, checks: [] }); return; }
    const checks = vals.map((x, i) => checkAnswer(x, spec.blanks[i], lenient, pack.compare));
    onReveal({ ok: checks.every((c) => c.ok), checks, typed: vals });
  };

  return (
    <form className="cv-cloze" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <p className="cv-sentence" lang={pack.code || undefined}>
        {spec.parts.map((p, i) => {
          if ('text' in p) return <span key={i}>{p.text}</span>;
          const k = ++bi;
          return (
            <input key={i} ref={(el) => { refs.current[k] = el; }} className="cv-gap" value={vals[k]} lang={pack.code || undefined} spellCheck={false} autoComplete="off"
              aria-label={`Gap ${k + 1} of ${spec.blanks.length}`} style={{ width: `${Math.max(4, spec.blanks[k][0].length + 2)}ch` }}
              onChange={(e) => setVals((q) => q.map((y, j) => (j === k ? e.target.value : y)))}
              onKeyDown={(e) => { if (e.key === 'Enter' && k < spec.blanks.length - 1 && vals[k].trim()) { e.preventDefault(); refs.current[k + 1]?.focus(); } }} />
          );
        })}
      </p>
      <p className="cv-sub">{spec.tr ?? v.meaning}</p>
      <CharRow target={refs} />
      <div className="cv-actions"><button type="submit" className="btn primary">{vals.every((x) => !x.trim()) ? 'Show answer' : 'Check'} <kbd>Enter</kbd></button></div>
    </form>
  );
}

/** Letter buttons for the cloze gaps (umlauts or accents, by language): they insert into whichever gap has focus. */
function CharRow({ target }: { target: React.RefObject<(HTMLInputElement | null)[]> }) {
  const pack = usePack();
  const chars = pack.helpers.kind === 'umlaut' ? ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'] : pack.helpers.kind === 'accents' ? pack.helpers.chars : [];
  const put = (ch: string) => {
    const el = target.current.find((x) => x === document.activeElement) ?? target.current[0];
    if (!el) return;
    const s = el.selectionStart ?? el.value.length, e = el.selectionEnd ?? s;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(el, el.value.slice(0, s) + ch + el.value.slice(e));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.focus(); el.setSelectionRange(s + ch.length, s + ch.length);
  };
  if (!chars.length) return null;
  return (
    <div className="umbar cloze-um" role="group" aria-label={pack.helperLabel}>
      {chars.map((u) => <button key={u} type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => put(u)} aria-label={`Insert ${u}`}>{u}</button>)}
    </div>
  );
}

function Back({ card, v, spec, outcome }: { card: CardRow; v: VocabRow; spec: CardSpec; outcome: Outcome }) {
  const pack = usePack();
  const verdict = outcome.ok === null ? null : outcome.skipped ? 'Here is the answer.' : outcome.ok ? 'Correct!' : 'Not quite.';
  const note = outcome.checks?.find((c) => c.correction);
  return (
    <div className="cv-back">
      {verdict && <p className={'verdict ' + (outcome.ok ? 'ok' : outcome.skipped ? '' : 'bad')} role="status">{verdict}</p>}
      {note?.correction && <p className="cv-sub">{pack.compare === 'fold' ? 'Accepted without accents.' : 'Accepted without special letters.'} Correct spelling: <b lang={pack.code || undefined}>{note.correction}</b></p>}
      {outcome.ok === false && outcome.typed && !outcome.skipped && <p className="cv-sub">You wrote: <span lang={pack.code || undefined}>{outcome.typed.filter(Boolean).join(' / ')}</span></p>}
      {outcome.picked && outcome.ok === false && <p className="cv-sub">You chose: {outcome.picked}</p>}

      {spec.mode === 'cloze' ? (
        <>
          <p className="cv-sentence" lang={pack.code || undefined}>
            {(() => { let k = -1; return spec.parts.map((p, i) => ('text' in p ? <span key={i}>{p.text}</span> : <mark key={i} className={outcome.checks?.[++k]?.ok === false ? 'gap-bad' : 'gap-ok'}>{p.blank[0]}</mark>)); })()}
          </p>
          {spec.tr && <p className="cv-sub">{spec.tr}</p>}
          <div className="cv-sub"><Word v={v} /></div>
        </>
      ) : card.kind === 'production' ? (
        <><Word v={v} /><p className="cv-sub">{v.meaning}</p></>
      ) : card.kind === 'article' ? (
        <><Word v={v} /><p className="cv-sub">{v.meaning}</p></>
      ) : (
        <><Word v={v} /><p className="cv-meaning">{v.meaning}</p></>
      )}
      <GrammarLine v={v} />
    </div>
  );
}

/** Short grammar line: verb forms, adjective degrees, prepositions' cases. */
function GrammarLine({ v }: { v: VocabRow }) {
  const bits: string[] = [];
  if (v.verb) {
    const x = v.verb;
    bits.push(`perfect with ${x.auxiliary === 'both' ? 'haben or sein' : x.auxiliary}`);
    if (x.separable) bits.push(`separable${x.prefix ? ` (${x.prefix}-)` : ''}`);
    if (x.praeteritum) bits.push(`Prät. ${x.praeteritum}`);
    if (x.partizip2) bits.push(`Part. II ${x.partizip2}`);
    if (x.case) bits.push(x.case);
  }
  if (v.adjective?.comparative) bits.push(`${v.adjective.comparative}, ${v.adjective.superlative ?? ''}`.trim());
  if (v.preposition?.cases.length) bits.push(`+ ${v.preposition.cases.join(' / ')}`);
  return bits.length ? <p className="cv-grammar" lang="de">{bits.join(' · ')}</p> : null;
}
