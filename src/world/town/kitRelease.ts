/**
 * Frees a kit only after the three.js scene that used it has been unmounted.
 *
 * The canvas content is rendered by react-three-fiber's own reconciler, so an effect cleanup in the DOM tree
 * (the World component) can run before the scene objects are removed from the three.js scene. A kit disposed in that gap
 * is drawn once more, and the renderer uploads its geometries again with nobody left to free them. The lease is held by a
 * component inside the canvas: its cleanup runs after the objects are detached, and the free is deferred one more tick so
 * a StrictMode unmount followed by an immediate remount keeps the kit.
 */
export interface Lease { acquire(): void; release(): void }
export function kitLease(kit: { dispose(): void }, defer: (fn: () => void) => void = (fn) => { setTimeout(fn, 0); }): Lease {
  let held = 0;
  return {
    acquire() { held++; },
    release() { held--; defer(() => { if (held <= 0) kit.dispose(); }); },
  };
}
