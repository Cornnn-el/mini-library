import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NewIslandForm } from '../islands/NewIslandForm';
import { useApp } from '../store/app';
import { Dialog } from '../tracker/shared/Dialog';
import '../tracker/shared/shared.css';
import '../islands/islands.css';
import { useChart } from './chartFlow';

/** "Chart this island": the New island form over the sea. Esc or Cancel closes it and nothing is created. */
export function ChartOverlay() {
  const phase = useChart((s) => s.phase);
  const dispatch = useChart((s) => s.dispatch);
  const mode = useApp((s) => s.mode);
  useEffect(() => { if (mode !== 'sea') useChart.setState({ phase: 'closed' }); }, [mode]);
  if (phase === 'closed' || mode !== 'sea') return null;
  return createPortal(
    <Dialog title="Chart this island" onClose={() => dispatch('cancel')}>
      <NewIslandForm submitLabel="Chart island" onCancel={() => dispatch('cancel')} onStart={() => dispatch('confirm')} onFail={() => dispatch('fail')} onDone={() => dispatch('done')} />
    </Dialog>,
    document.body,
  );
}
