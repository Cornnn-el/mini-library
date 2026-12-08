import { useEffect } from 'react';
import { useApp } from '../store/app';
import { IslandButton } from '../islands/IslandButton';
import { ChartOverlay } from '../sea/ChartOverlay';
import { Compass } from '../sea/CompassStrip';
import { UNCHARTED_ID } from '../sea/uncharted';
import '../islands/islands.css';

/** HTML overlay for the 3D world: door prompt, load errors, controls hint. */
export function Hud() {
  const mode = useApp((s) => s.mode);
  const nearDoor = useApp((s) => s.nearDoor);
  const nearBoat = useApp((s) => s.nearBoat);
  const dock = useApp((s) => s.dock);
  const seaHint = useApp((s) => s.seaHint);
  const notice = useApp((s) => s.notice);
  const viewMode = useApp((s) => s.viewMode);
  const toggleView = useApp((s) => s.toggleViewMode);

  // Warm the library chunk as soon as the door is within reach.
  useEffect(() => { if (nearDoor) void import('../library/Library'); }, [nearDoor]);

  if (mode !== 'world' && mode !== 'sea') return null;
  const sea = mode === 'sea';
  return (
    <>
      {notice && <div className="notice" role="alert">{notice}</div>}
      {sea && <Compass />}
      {sea && <ChartOverlay />}
      {sea && seaHint && <div className="sea-hint" role="status">Thick fog ahead. Turn back.</div>}
      {sea && dock && (
        <div className="prompt" role="status">
          <kbd>E</kbd> {dock.id === UNCHARTED_ID ? 'Press E to chart this island' : `Press E to dock at ${dock.name}`}
        </div>
      )}
      {!sea && nearBoat && (
        <div className="prompt" role="status">
          <kbd>E</kbd> Press E to set sail
        </div>
      )}
      {nearDoor && (
        <div className="prompt" role="status">
          <kbd>E</kbd> Press E to enter the library
        </div>
      )}
      <div className="isl-world"><IslandButton /></div>
      <div className={'controls-help' + (sea ? ' sea' : '')} key={mode}>
        {sea ? `W/S throttle · A/D steer · Shift boost · drag to look · ${viewMode === 'first' ? 'V third person' : 'scroll to zoom · V first person'}` : viewMode === 'first' ? 'WASD move · Shift run · drag to look · V third person' : 'WASD move · Shift run · drag to orbit · scroll to zoom · V first person'}
      </div>
      <button className="view-btn" onClick={(e) => { toggleView(); e.currentTarget.blur(); }} aria-label={viewMode === 'first' ? 'Switch to third person view' : 'Switch to first person view'}>
        <kbd>V</kbd> {viewMode === 'first' ? 'Third person' : 'First person'}
      </button>
    </>
  );
}
