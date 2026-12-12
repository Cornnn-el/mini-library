import { Icon } from '../../icons/Icon';
import { useCallback, useEffect, useState } from 'react';
import type { CardRow, SettingsRow } from '../../db/db';
import { HintToast } from '../shared/HintToast';
import { useActiveIsland, usePack } from '../../islands/store';
import { useVocab } from '../vocab/store';
import { FreeDialog } from './FreeDialog';
import { SettingsDialog } from './SettingsDialog';
import { StudySession } from './StudySession';
import { freeCards, loadSettings, planToday, saveSettings, usageToday } from './repo';
import type { Source } from './useSession';
import { db } from '../../db/db';
import './review.css';
import '../shared/shared.css';

interface Home { settings: SettingsRow; counts: { new: number; learning: number; review: number }; ids: string[]; newDone: number; reviewsDone: number; words: number; dueLater: number }
type Panel = null | 'settings' | 'free';

/** `practice`: word ids to start a free-practice session on right away (from Progress > Weak words). */
export default function ReviewTab({ onGoVocab, practice, onPracticeStarted }: { onGoVocab: () => void; practice?: string[] | null; onPracticeStarted?: () => void }) {
  const [home, setHome] = useState<Home | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [source, setSource] = useState<Source | null>(null);
  const load = useVocab((s) => s.load);
  const island = useActiveIsland();
  const pack = usePack();
  const islandId = island?.id ?? '';

  const refresh = useCallback(async () => {
    const settings = await loadSettings();
    const now = Date.now();
    const [plan, used, words] = await Promise.all([planToday(settings, islandId, now), usageToday(now, settings.rolloverHour, islandId), db.vocab.where('islandId').equals(islandId).count()]);
    const dueLater = await db.cards.where('islandId').equals(islandId).filter((c) => !c.suspended && c.state !== 'new' && c.due > now).count();
    setHome({ settings, ids: plan.ids, counts: { new: plan.counts.new, learning: plan.counts.learning, review: plan.counts.review }, newDone: used.newDone, reviewsDone: used.reviewsDone, words, dueLater });
  }, [islandId]);

  useEffect(() => { void refresh(); }, [refresh]);

  // Start free practice on exactly these words (all card kinds, shuffled).
  useEffect(() => {
    if (!practice?.length) return;
    let alive = true;
    void freeCards(practice, [...pack.cardKinds]).then((cards) => {
      if (!alive) return;
      onPracticeStarted?.();
      if (cards.length) setSource({ kind: 'free', cards: cards.sort(() => Math.random() - 0.5) });
    });
    return () => { alive = false; };
  }, [practice, onPracticeStarted, pack]);

  const exit = () => { setSource(null); void refresh(); void load(); };

  if (source && home) return <StudySession source={source} settings={home.settings} onExit={exit} />;
  if (!home) return <p className="help pad">Loading…</p>;

  const total = home.ids.length;
  const { settings: st, counts } = home;
  return (
    <section className="rv" aria-label="Review">
      <div className="rv-card">
        <h2>Today</h2>
        {home.words === 0 ? (
          <div className="vl-empty"><h3>No {pack.id === 'topic' ? 'cards' : 'words'} yet</h3><p>Add a few {pack.id === 'topic' ? 'cards' : 'words'} in the {pack.tabLabel} tab, then come back to study them.</p>
            <button type="button" className="btn primary" onClick={onGoVocab}>Go to {pack.tabLabel}</button></div>
        ) : (
          <>
            <ul className="rv-counts" aria-label="Cards to study today">
              <li><b className="c-new">{counts.new}</b> New</li>
              <li><b className="c-learn">{counts.learning}</b> Learning</li>
              <li><b className="c-rev">{counts.review}</b> To review</li>
            </ul>
            <p className="help">Done today: {home.newDone} of {st.newPerDay} new cards, {home.reviewsDone} of {st.maxReviewsPerDay} reviews.</p>
            <div className="rv-actions">
              <button type="button" className="btn primary big" disabled={total === 0} onClick={() => setSource({ kind: 'scheduled', ids: home.ids })}>
                {total ? `Start review (${total})` : 'All done for now'}
              </button>
              <button type="button" className="btn" onClick={() => setPanel('free')}>Free practice…</button>
            </div>
            {total === 0 && <p className="help">{home.dueLater ? `${home.dueLater} cards are scheduled for later. ` : ''}Nothing is due. You can still practice with Free practice, or add more {pack.id === 'topic' ? 'cards' : 'words'}.</p>}
          </>
        )}
        <button type="button" className="btn small rv-set" onClick={() => setPanel('settings')}><Icon name="settings" />Settings…</button>
      </div>
      <HintToast />
      {panel === 'settings' && <SettingsDialog settings={st} onClose={() => setPanel(null)} onSave={(s) => { void saveSettings(s).then(() => { setPanel(null); void refresh(); }); }} />}
      {panel === 'free' && <FreeDialog onClose={() => setPanel(null)} onStart={(cards: CardRow[]) => { setPanel(null); setSource({ kind: 'free', cards }); }} />}
    </section>
  );
}
