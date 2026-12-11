import { useEffect, useState } from 'react';
import type { Heading } from './extract';

const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const blockEl = (id: string) => document.querySelector<HTMLElement>(`.bn-block-outer[data-id="${CSS.escape(id)}"]`);

/** Sticky right rail with the page's headings. Click scrolls to the heading; the section being read is marked. Hidden on narrow screens by CSS. */
export function Toc({ headings, scroller }: { headings: Heading[]; scroller: React.RefObject<HTMLElement | null> }) {
  const [hidden, setHidden] = useState(false);
  const [current, setCurrent] = useState('');

  useEffect(() => {
    const box = scroller.current;
    if (!box || !headings.length) return;
    const update = () => {
      const top = box.getBoundingClientRect().top + 90;
      let cur = '';
      for (const h of headings) { const el = blockEl(h.id); if (el && el.getBoundingClientRect().top <= top) cur = h.id; }
      setCurrent(cur || headings[0].id);
    };
    update();
    box.addEventListener('scroll', update, { passive: true });
    return () => box.removeEventListener('scroll', update);
  }, [headings, scroller]);

  if (!headings.length) return <aside className="toc toc-empty" aria-label="Table of contents"><p className="help">Headings you add will appear here.</p></aside>;
  return (
    <aside className={'toc' + (hidden ? ' off' : '')} aria-label="Table of contents">
      <button type="button" className="toc-fold" aria-expanded={!hidden} onClick={() => setHidden((v) => !v)}>{hidden ? 'Contents' : 'Hide contents'}</button>
      {!hidden && (
        <ol>
          {headings.map((h) => (
            <li key={h.id} className={`toc-l${h.level}`}>
              <button type="button" className={h.id === current ? 'on' : ''} aria-current={h.id === current ? 'location' : undefined}
                onClick={() => blockEl(h.id)?.scrollIntoView({ block: 'start', behavior: reduce() ? 'auto' : 'smooth' })}>{h.text}</button>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
