import { useCallback, useEffect, useMemo, useState } from 'react';
import { useActiveIsland, useIslands } from '../../islands/store';
import { ActivityChart } from './ActivityChart';
import { DistributionChart } from './DistributionChart';
import { GrowthChart } from './GrowthChart';
import { RetentionChart } from './RetentionChart';
import { StudyTimePanel } from './StudyTimePanel';
import { UpcomingChart } from './UpcomingChart';
import { WeeklyChart } from './WeeklyChart';
import { insightsFor } from './insights';
import type { GrowthRange } from './growth';
import { Heatmap } from './Heatmap';
import { StudyLogPanel } from './StudyLogPanel';
import { WeakWords } from './WeakWords';
import { loadProgress, type ProgressData } from './repo';
import { addDays, computeStreak } from './stats';
import '../shared/shared.css';
import './progress.css';

export default function ProgressTab({ onPractice }: { onPractice: (vocabIds: string[]) => void }) {
  const [d, setD] = useState<ProgressData | null>(null);
  const [all, setAll] = useState(false);
  const [range, setRange] = useState<GrowthRange>('12m');
  const island = useActiveIsland();
  const islandCount = useIslands((s) => s.islands.filter((i) => !i.archived).length);
  const islandId = island?.id ?? '';
  const reload = useCallback(() => { void loadProgress({ islandId, all }).then(setD); }, [islandId, all]);
  useEffect(reload, [reload]);

  // Active day = at least one review or one log entry, on the same study day (04:00 rollover) as the Review tab.
  const streak = useMemo(() => {
    if (!d) return null;
    return computeStreak(d.streakDays, d.today);
  }, [d]);

  const ins = useMemo(() => (d ? insightsFor(d.insight, range) : null), [d, range]);

  if (!d || !streak || !ins) return <p className="help pad">Loading…</p>;
  const todayStat = d.activity.get(d.today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(d.today, -i));
  const weekReviews = week.reduce((s, k) => s + (d.activity.get(k)?.reviews ?? 0), 0);
  const weekDays = week.filter((k) => d.activity.has(k) || d.log.some((r) => r.date === k)).length;
  const todayMin = d.log.filter((r) => r.date === d.today).reduce((s, r) => s + (r.minutes ?? 0), 0);
  const rollover = `${String(d.settings.rolloverHour).padStart(2, '0')}:00`;

  return (
    <section className="pg" aria-label="Progress">
      {islandCount > 1 && (
        <div className="pg-scope" role="group" aria-label="Progress scope">
          <button type="button" className={'btn small' + (!all ? ' primary' : '')} aria-pressed={!all} onClick={() => setAll(false)}>{island?.name ?? 'This island'}</button>
          <button type="button" className={'btn small' + (all ? ' primary' : '')} aria-pressed={all} onClick={() => setAll(true)}>All islands</button>
        </div>
      )}
      <ul className="pg-tiles">
        <li className="tile"><b>{streak.current}</b><span>day streak</span><small>Best: {streak.longest}</small></li>
        <li className="tile"><b>{todayStat?.reviews ?? 0}</b><span>reviews today</span><small>Goal {d.settings.dailyGoal}{todayMin ? ` · ${todayMin} min logged` : ''}</small></li>
        <li className="tile"><b>{weekReviews}</b><span>reviews, last 7 days</span><small>{weekDays} active day{weekDays === 1 ? '' : 's'}</small></li>
      </ul>
      <p className="help pg-note">A day runs from {rollover} to {rollover}, the same as in Review, so a late-night session counts for one day. The streak counts every island; charts, heatmap, weak words and log follow the scope above.</p>
      <h2 className="pg-h">Reviews and study time</h2>
      <div className="pg-grid">
        <div className="pg-card"><ActivityChart activity={d.activity} today={d.today} goal={d.settings.dailyGoal} /></div>
        <div className="pg-card"><UpcomingChart ins={ins} /></div>
        <div className="pg-card span2"><Heatmap activity={d.activity} log={d.log} today={d.today} /></div>
        <div className="pg-card span2"><StudyTimePanel ins={ins} /></div>
      </div>
      <h2 className="pg-h">Vocabulary</h2>
      <div className="pg-grid">
        <div className="pg-card"><GrowthChart ins={ins} range={range} onRange={setRange} /></div>
        <div className="pg-card"><WeeklyChart ins={ins} /></div>
        <div className="pg-card"><RetentionChart ins={ins} desired={d.settings.desiredRetention} /></div>
        <div className="pg-card"><DistributionChart dist={ins.dist} tagsNote={ins.dist.some((x) => x.id === 'tags')} /></div>
      </div>
      <h2 className="pg-h">Practice and log</h2>
      <WeakWords words={d.weak} onPractice={onPractice} />
      <StudyLogPanel key={islandId} log={d.log} today={d.today} onChange={reload} />
    </section>
  );
}
