import { ArticleBadge } from '../shared/ArticleBadge';
import type { WeakWord } from './repo';

/** Words you forget most. The button practices exactly these words (free practice, schedule untouched). */
export function WeakWords({ words, onPractice }: { words: WeakWord[]; onPractice: (vocabIds: string[]) => void }) {
  return (
    <section className="pg-card" aria-labelledby="weak-h">
      <div className="chart-head">
        <h3 id="weak-h">Weak words</h3>
        <button type="button" className="btn small primary" disabled={!words.length} onClick={() => onPractice(words.map((w) => w.vocab.id))}>
          Practice these {words.length || ''} words
        </button>
      </div>
      {words.length === 0 ? (
        <p className="help">No weak words yet. Words you forget often or are fading from memory will show up here after you have reviewed them.</p>
      ) : (
        <ol className="weak">
          {words.map((w) => (
            <li key={w.vocab.id}>
              <span className="weak-word" lang="de"><ArticleBadge article={w.vocab.article} /> <b>{w.vocab.lemma}</b></span>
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
