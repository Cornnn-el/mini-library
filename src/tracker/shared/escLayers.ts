// A stack of things that Esc should close first (drawers, dialogs). Only when the stack
// is empty does Esc leave the library.
interface Layer { close: () => void }
const stack: Layer[] = [];
let bound = false;

// Editor popups (block menu, "/" and "@" menus) close themselves on Esc. They are gone from the page by the time the
// app-level handler runs, so note at the start of the key press whether one was open.
const POPUPS = '.mantine-Menu-dropdown, .bn-suggestion-menu';
let popupOpenOnEsc = false;
if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => { popupOpenOnEsc = e.key === 'Escape' && !!document.querySelector(POPUPS); }, true);

export const hasEscLayer = () => stack.length > 0 || popupOpenOnEsc;

/** Close the topmost layer. Returns false when there is none. */
export function runTopEscLayer(): boolean {
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.close();
  return true;
}

export function pushEscLayer(close: () => void): () => void {
  const layer: Layer = { close };
  stack.push(layer);
  if (!bound && typeof window !== 'undefined') {
    bound = true;
    // Capture phase: runs before the editor or the app-level Esc handler.
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.isComposing && runTopEscLayer()) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  }
  return () => { const i = stack.indexOf(layer); if (i >= 0) stack.splice(i, 1); };
}
