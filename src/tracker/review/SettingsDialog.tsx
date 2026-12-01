import { useState } from 'react';
import type { SettingsRow } from '../../db/db';
import { useActiveIsland, usePack } from '../../islands/store';
import { Dialog } from '../shared/Dialog';
import { normalizeSettings } from './settings';

interface Props { settings: SettingsRow; onSave: (s: SettingsRow) => void; onClose: () => void }

export function SettingsDialog({ settings, onSave, onClose }: Props) {
  const pack = usePack();
  const island = useActiveIsland();
  const [s, setS] = useState(settings);
  const set = <K extends keyof SettingsRow>(k: K, v: SettingsRow[K]) => setS((x) => ({ ...x, [k]: v }));
  const num = (k: 'newPerDay' | 'maxReviewsPerDay') => (e: React.ChangeEvent<HTMLInputElement>) => set(k, e.target.value === '' ? 0 : Number(e.target.value));

  return (
    <Dialog title="Review settings" onClose={onClose}
      footer={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="submit" form="rs-form" className="btn primary">Save</button>
      </>}>
      <form id="rs-form" className="ed" onSubmit={(e) => { e.preventDefault(); onSave(normalizeSettings(s)); }}>
        <p className="help">The two daily limits below apply to each island separately{island ? ` (now: ${island.name})` : ''}. Today's count is taken from your review history for that island, so reviewing on one island never uses up another's limit. Everything else here is shared by all islands.</p>
        <div className="grid2">
          <label className="sel"><span className="lbl">New cards per day</span>
            <input className="num" type="number" min={0} max={500} value={s.newPerDay} onChange={num('newPerDay')} />
          </label>
          <label className="sel"><span className="lbl">Maximum reviews per day</span>
            <input className="num" type="number" min={0} max={9999} value={s.maxReviewsPerDay} onChange={num('maxReviewsPerDay')} />
          </label>
        </div>
        <label className="sel"><span className="lbl">Daily goal (reviews)</span>
          <input className="num" type="number" min={1} max={1000} value={s.dailyGoal} onChange={(e) => set('dailyGoal', e.target.value === '' ? 1 : Number(e.target.value))} />
          <span className="help">Shown as the goal line on the Progress chart.</span>
        </label>
        <label className="sel"><span className="lbl">Desired retention: {Math.round(s.desiredRetention * 100)}%</span>
          <input type="range" min={70} max={99} value={Math.round(s.desiredRetention * 100)} onChange={(e) => set('desiredRetention', Number(e.target.value) / 100)} />
          <span className="help">How likely you want to remember a card when it comes back. Higher means shorter gaps and more reviews. 90% is a good start. It applies to cards you answer from now on.</span>
        </label>
        <label className="sel"><span className="lbl">New day starts at</span>
          <select value={s.rolloverHour} onChange={(e) => set('rolloverHour', Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
          </select>
          <span className="help">Studying after midnight but before this hour still counts for the previous day.</span>
        </label>
        <label className="check"><input type="checkbox" checked={s.lenientUmlaut} onChange={(e) => set('lenientUmlaut', e.target.checked)} />
          {pack.compare === 'de' ? 'Accept ae, oe, ue and ss for ä, ö, ü and ß, and ignore capital letters'
            : pack.compare === 'fold' ? 'Ignore capital letters and accents when checking typed answers'
              : 'Ignore capital letters when checking typed answers'}
        </label>
        {pack.tts && (
          <label className="check"><input type="checkbox" checked={s.autoplayAudio} onChange={(e) => set('autoplayAudio', e.target.checked)} />
            Play the pronunciation automatically when a {pack.label} word appears
          </label>
        )}
        <details className="disc"><summary>About the scheduler (FSRS)</summary>
          <p className="help">Cards are scheduled with FSRS, a memory model that estimates how stable each memory is and how hard each card is for you, then picks the day when you would have about the desired chance of remembering it. The older SM-2 method (Anki's classic default) uses a fixed ease factor per card and the same growth rule for everything, so it tends to ask for more reviews than needed or lets hard cards slip. FSRS usually needs fewer reviews for the same retention, and the retention setting above is something you can actually choose.</p>
        </details>
      </form>
    </Dialog>
  );
}
