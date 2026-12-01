import { useIslands } from '../../islands/store';
import { ArticleBadge } from '../shared/ArticleBadge';
import type { WeakWord } from './repo';

/** Words you forget most. The button practices exactly these words (free practice, schedule untouched). */
export function WeakWords({ words, onPractice }: { words: WeakWord[]; onPractice: (vocabIds: string[]) => void }) {
  // With "All islands" the list can hold words of other islands. Practice runs on the open island, so only its words are offered.
  const activeId = useIslands((s) => s.activeId);
  const here = words.filter((w) => w.vocab.islandId === activeId);
  return (
    <section className="pg-card" aria-labelledby="weak-h">
      <div className="chart-head">
        <h3 id="weak-h">Weak words</h3>
        <button type="button" className="btn small primary" disabled={!here.length} onClick={() => onPractice(here.map((w) => w.vocab.id))}>
          Practice {here.length === words.length ? 'these' : 'the'} {here.length || ''} {here.length === words.length ? '' : 'of this island\'s '}words
        </button>
      </div>
      {words.length === 0 ? (
        <p className="help">No weak words yet. Words you forget often or are fading from memory will show up here after you have reviewed them.</p>
      ) : (
        <ol className="weak">
          {words.map((w) => (
            <li key={w.vocab.id}>
              <span className="weak-word"><ArticleBadge article={w.vocab.article} /> <b>{w.vocab.lemma}</b></span>
              <span className="weak-mean">{w.vocab.meaning}</span>
              <span className="weak-n">{w.lapses} lapse{w.lapses === 1 ? '' : 's'}</span>
              <span className="weak-n">recall {Math.round(w.retrievability * 100)}%</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
