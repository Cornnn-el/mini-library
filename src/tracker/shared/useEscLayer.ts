import { useEffect, useRef } from 'react';
import { pushEscLayer } from './escLayers';

/** While `active`, Esc calls `onClose` (topmost layer first) instead of leaving the library. */
export function useEscLayer(active: boolean, onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => (active ? pushEscLayer(() => ref.current()) : undefined), [active]);
}
