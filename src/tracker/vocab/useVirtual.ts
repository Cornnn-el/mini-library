import { useEffect, useState, type RefObject } from 'react';

/** Fixed-height windowing: which rows are visible in a scroll container. */
export function useVirtual(ref: RefObject<HTMLElement | null>, count: number, rowHeight: number, overscan: number) {
  const [view, setView] = useState({ top: 0, height: 600 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const read = () => { raf = 0; setView({ top: el.scrollTop, height: el.clientHeight }); };
    const queue = () => { if (!raf) raf = requestAnimationFrame(read); };
    read();
    el.addEventListener('scroll', queue, { passive: true });
    const ro = new ResizeObserver(queue);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', queue); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [ref]);

  const start = Math.max(0, Math.floor(view.top / rowHeight) - overscan);
  const end = Math.min(count, Math.ceil((view.top + view.height) / rowHeight) + overscan);
  return { start, end, total: count * rowHeight };
}
