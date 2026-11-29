import { useRef } from 'react';
import { TRACKER } from '../../config';
import type { VocabRow } from '../../db/db';
import { ArticleBadge } from '../shared/ArticleBadge';
import { RegisterBadge } from '../shared/RegisterBadge';
import { SpeakerButton } from '../shared/SpeakerButton';
import { typeLabel } from '../shared/constants';
import type { WordStatus } from './cards';
import { useVirtual } from './useVirtual';

const STATUS: Record<WordStatus, string> = { new: 'New', learning: 'Learning', review: 'Review', suspended: 'Suspended' };

interface Props { rows: VocabRow[]; statuses: Record<string, WordStatus>; onOpen: (v: VocabRow) => void; empty: boolean }

/** Windowed list: only the rows on screen are in the DOM, so 2000+ words stay smooth. */
export function VocabList({ rows, statuses, onOpen, empty }: Props) {
  const scroll = useRef<HTMLDivElement>(null);
  const { start, end, total } = useVirtual(scroll, rows.length, TRACKER.rowHeight, TRACKER.overscan);

  return (
    <div className="vl" ref={scroll}>
      {rows.length === 0 ? (
        <div className="vl-empty">
          {empty ? (<><h3>Your word list is empty</h3><p>Type a German word and its meaning above, then press Enter. Start with something like <b>der Tisch</b> / table.</p></>)
            : (<><h3>No words match</h3><p>Try a different search or clear the filters.</p></>)}
        </div>
      ) : (
        <ul className="vl-inner" style={{ height: total }} aria-label={`${rows.length} words`}>
          {rows.slice(start, end).map((v, i) => {
            const idx = start + i;
            return (
              <li key={v.id} className="vrow" style={{ top: idx * TRACKER.rowHeight, height: TRACKER.rowHeight }} aria-posinset={idx + 1} aria-setsize={rows.length}>
                <button type="button" className="vrow-main" onClick={() => onOpen(v)} aria-label={`Edit ${v.article ? v.article + ' ' : ''}${v.lemma}`}>
                  <span className="vrow-word">
                    <ArticleBadge article={v.article} />
                    <span className="lemma">{v.lemma}</span>
                    {v.plural && <span className="plural">({v.plural})</span>}
                  </span>
                  <span className="vrow-mean">{v.meaning}</span>
                </button>
                <span className="vrow-meta">
                  <span className="pill type">{typeLabel(v.type)}</span>
                  {v.level && <span className="pill lvl">{v.level}</span>}
                  <RegisterBadge register={v.register} />
                  {v.tags.slice(0, 2).map((t) => <span key={t} className="pill tag">{t}</span>)}
                  <span className={'pill st st-' + (statuses[v.id] ?? 'new')}>{STATUS[statuses[v.id] ?? 'new']}</span>
                </span>
                <SpeakerButton word={v} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
