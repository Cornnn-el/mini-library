import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityChart } from './ActivityChart';
import { Heatmap } from './Heatmap';
import { StudyLogPanel } from './StudyLogPanel';
import { WeakWords } from './WeakWords';
import { loadProgress, type ProgressData } from './repo';
import { addDays, computeStreak } from './stats';
import '../shared/shared.css';
import './progress.css';

export default function ProgressTab({ onPractice }: { onPractice: (vocabIds: string[]) => void }) {
  const [d, setD] = useState<ProgressData | null>(null);
  const reload = useCallback(() => { void loadProgress().then(setD); }, []);
  useEffect(reload, [reload]);

  // Active day = at least one review or one log entry, on the same study day (04:00 rollover) as the Review tab.
  const streak = useMemo(() => {
    if (!d) return null;
    const active = new Set(d.activity.keys());
    d.log.forEach((r) => active.add(r.date));
    return computeStreak(active, d.today);
  }, [d]);

  if (!d || !streak) return <p className="help pad">Loading…</p>;
  const todayStat = d.activity.get(d.today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(d.today, -i));
  const weekReviews = week.reduce((s, k) => s + (d.activity.get(k)?.reviews ?? 0), 0);
  const weekDays = week.filter((k) => d.activity.has(k) || d.log.some((r) => r.date === k)).length;
  const todayMin = d.log.filter((r) => r.date === d.today).reduce((s, r) => s + (r.minutes ?? 0), 0);
  const rollover = `${String(d.settings.rolloverHour).padStart(2, '0')}:00`;

  return (
    <section className="pg" aria-label="Progress">
      <ul className="pg-tiles">
        <li className="tile"><b>{streak.current}</b><span>day streak</span><small>Best: {streak.longest}</small></li>
        <li className="tile"><b>{todayStat?.reviews ?? 0}</b><span>reviews today</span><small>Goal {d.settings.dailyGoal}{todayMin ? ` · ${todayMin} min logged` : ''}</small></li>
        <li className="tile"><b>{weekReviews}</b><span>reviews, last 7 days</span><small>{weekDays} active day{weekDays === 1 ? '' : 's'}</small></li>
      </ul>
      <p className="help pg-note">A day runs from {rollover} to {rollover}, the same as in Review, so a late-night session counts for one day.</p>
      <div className="pg-card"><ActivityChart activity={d.activity} today={d.today} goal={d.settings.dailyGoal} /></div>
      <div className="pg-card"><Heatmap activity={d.activity} log={d.log} today={d.today} /></div>
      <WeakWords words={d.weak} onPractice={onPractice} />
      <StudyLogPanel log={d.log} today={d.today} onChange={reload} />
    </section>
  );
}
