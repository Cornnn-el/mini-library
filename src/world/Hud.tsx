import { useEffect } from 'react';
import { useApp } from '../store/app';
import { IslandButton } from '../islands/IslandButton';
import '../islands/islands.css';

/** HTML overlay for the 3D world: door prompt, load errors, controls hint. */
export function Hud() {
  const mode = useApp((s) => s.mode);
  const nearDoor = useApp((s) => s.nearDoor);
  const notice = useApp((s) => s.notice);

  // Warm the library chunk as soon as the door is within reach.
  useEffect(() => { if (nearDoor) void import('../library/Library'); }, [nearDoor]);

  if (mode !== 'world') return null;
  return (
    <>
      {notice && <div className="notice" role="alert">{notice}</div>}
      {nearDoor && (
        <div className="prompt" role="status">
          <kbd>E</kbd> Press E to enter the library
        </div>
      )}
      <div className="isl-world"><IslandButton /></div>
      <div className="controls-help">WASD move · Shift run · drag to orbit · scroll to zoom</div>
    </>
  );
}
