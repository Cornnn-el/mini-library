import type { Rating } from './scheduler';

const BTN: { r: Rating; name: string; cls: string }[] = [
  { r: 1, name: 'Again', cls: 'again' }, { r: 2, name: 'Hard', cls: 'hard' },
  { r: 3, name: 'Good', cls: 'good' }, { r: 4, name: 'Easy', cls: 'easy' },
];

interface Props { scheduled: boolean; suggested: Rating; labels: Record<Rating, string> | null; onRate: (r: Rating) => void }

/** Scheduled: four buttons with the next interval under each. Free practice: just missed / got it. */
export function RatingBar({ scheduled, suggested, labels, onRate }: Props) {
  const list = scheduled ? BTN : [{ r: 1 as Rating, name: 'Missed it', cls: 'again' }, { r: 3 as Rating, name: 'Got it', cls: 'good' }];
  return (
    <div className="rate" role="group" aria-label="How well did you know it?">
      {list.map(({ r, name, cls }) => (
        <button key={r} type="button" className={`rbtn ${cls}` + (r === suggested ? ' sug' : '')} onClick={() => onRate(r)}
          aria-keyshortcuts={String(r)}>
          <span className="rname">{name}</span>
          {labels && <span className="rint">{labels[r]}</span>}
          <kbd>{r}</kbd>
        </button>
      ))}
      <p className="rate-hint">Space = {suggested === 1 ? (scheduled ? 'Again' : 'Missed it') : (scheduled ? 'Good' : 'Got it')}</p>
    </div>
  );
}
