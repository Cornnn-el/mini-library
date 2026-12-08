import { useApp } from '../store/app';

export const keys: Record<string, boolean> = {};

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export const clearKeys = () => { for (const k in keys) keys[k] = false; };

/** Own tiny key tracker (drei KeyboardControls would preventDefault typing keys). */
export function bindWorldInput(onInteract: () => void, onToggleView: () => void = () => { }) {
  const down = (e: KeyboardEvent) => {
    const m = useApp.getState().mode;
    if ((m !== 'world' && m !== 'sea') || isTyping(e.target)) return;
    keys[e.code] = true;
    if (e.code === 'KeyE') { e.preventDefault(); if (!e.repeat) onInteract(); } // preventDefault: an E that opens a form must not be typed into it
    if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) onToggleView();
  };
  const up = (e: KeyboardEvent) => { keys[e.code] = false; };
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  addEventListener('blur', clearKeys);
  return () => {
    removeEventListener('keydown', down);
    removeEventListener('keyup', up);
    removeEventListener('blur', clearKeys);
  };
}
