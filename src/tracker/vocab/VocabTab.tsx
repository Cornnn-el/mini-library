import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { VocabRow } from '../../db/db';
import { HintToast } from '../shared/HintToast';
import { CsvDialog, download } from './CsvDialog';
import { QuickAdd } from './QuickAdd';
import { QuickReference } from './QuickReference';
import { VocabEditor } from './VocabEditor';
import { VocabFilters } from './VocabFilters';
import { VocabList } from './VocabList';
import { draftFromParsed, emptyDraft, type Draft } from './model';
import { usePack } from '../../islands/store';
import { parseGerman, plainParse } from './parse';
import { DEFAULT_FILTERS, filterVocab, sortVocab, type Filters } from './search';
import { useVocab } from './store';
import { vocabToCsv } from './csv';
import './vocab.css';
import '../shared/shared.css';

type Panel = null | { kind: 'edit'; word: VocabRow | null; seed?: Draft } | { kind: 'csv' } | { kind: 'ref' };

export default function VocabTab() {
  const pack = usePack();
  const { items, statuses, loaded, load } = useVocab();
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [panel, setPanel] = useState<Panel>(null);
  const q = useDeferredValue(filters.q);

  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(
    () => sortVocab(filterVocab(items, statuses, { ...filters, q }), filters.sort),
    [items, statuses, filters, q],
  );

  const details = (term: string, meaning: string) => {
    const p = pack.smartParse ? parseGerman(term) : plainParse(term);
    setPanel({ kind: 'edit', word: null, seed: p ? draftFromParsed(p, meaning, false) : { ...emptyDraft(), meaning } });
  };

  return (
    <section className="vt" aria-label={pack.id === 'topic' ? 'Cards' : 'Vocabulary'}>
      <div className="vt-head">
        <QuickAdd onDetails={details} />
        <div className="vt-tools">
          <button type="button" className="btn small" onClick={() => setPanel({ kind: 'csv' })}>Import CSV</button>
          <button type="button" className="btn small" disabled={!items.length} onClick={() => download('vocab.csv', vocabToCsv(items, pack))}>Export CSV</button>
          {pack.quickReference && <button type="button" className="btn small" onClick={() => setPanel({ kind: 'ref' })}>Quick reference</button>}
        </div>
      </div>
      <VocabFilters filters={filters} onChange={setFilters} items={items} shown={rows.length} />
      {loaded ? <VocabList rows={rows} statuses={statuses} empty={items.length === 0} onOpen={(w) => setPanel({ kind: 'edit', word: w })} /> : <p className="help pad">Loading…</p>}
      <HintToast />
      {panel?.kind === 'edit' && <VocabEditor key={panel.word?.id ?? 'new'} word={panel.word} seed={panel.seed} onClose={() => setPanel(null)} />}
      {panel?.kind === 'csv' && <CsvDialog onClose={() => setPanel(null)} />}
      {panel?.kind === 'ref' && <QuickReference onClose={() => setPanel(null)} />}
    </section>
  );
}
