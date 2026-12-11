import { useEffect, useRef, useState } from 'react';
import { createReactBlockSpec } from '@blocknote/react';
import { useEscLayer } from '../tracker/shared/useEscLayer';

export const CALLOUT_VARIANTS = ['info', 'tip', 'warning', 'rule', 'example'] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];
export const VARIANT_LABEL: Record<CalloutVariant, string> = { info: 'Info', tip: 'Tip', warning: 'Warning', rule: 'Grammar rule', example: 'Example' };
export const VARIANT_ICON: Record<CalloutVariant, string> = { info: 'ℹ️', tip: '💡', warning: '⚠️', rule: '📏', example: '✏️' };
const EMOJIS = ['💡', 'ℹ️', '⚠️', '📏', '✏️', '✅', '❗', '❓', '📌', '🔑', '📖', '🗣️', '⭐', '🚫', '🧠', '🎯'];

export const calloutBlock = createReactBlockSpec(
  {
    type: 'callout',
    propSchema: {
      variant: { default: 'info', values: [...CALLOUT_VARIANTS] },
      icon: { default: VARIANT_ICON.info },
    },
    content: 'inline',
  },
  {
    render: ({ block, editor, contentRef }) => {
      const variant = block.props.variant as CalloutVariant;
      const [open, setOpen] = useState(false);
      const root = useRef<HTMLDivElement>(null);
      useEscLayer(open, () => setOpen(false));
      useEffect(() => {
        if (!open) return;
        const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', away);
        return () => document.removeEventListener('mousedown', away);
      }, [open]);
      const set = (props: Partial<{ variant: CalloutVariant; icon: string }>) => editor.updateBlock(block, { props });
      return (
        <div className={`callout callout-${variant}`} ref={root} data-callout-variant={variant}>
          <div className="callout-side" contentEditable={false}>
            <button type="button" className="callout-icon" aria-haspopup="dialog" aria-expanded={open}
              aria-label={`${VARIANT_LABEL[variant]} callout. Change icon or type`} onClick={() => setOpen((v) => !v)}>{block.props.icon}</button>
            {open && (
              <div className="callout-pop" role="dialog" aria-label="Callout icon and type">
                <div className="callout-kinds" role="group" aria-label="Type">
                  {CALLOUT_VARIANTS.map((v) => (
                    <button key={v} type="button" className={`callout-kind callout-${v}` + (v === variant ? ' on' : '')} aria-pressed={v === variant}
                      onClick={() => set({ variant: v, icon: block.props.icon === VARIANT_ICON[variant] ? VARIANT_ICON[v] : block.props.icon })}>{VARIANT_LABEL[v]}</button>
                  ))}
                </div>
                <div className="callout-emojis" role="group" aria-label="Icon">
                  {EMOJIS.map((e) => (
                    <button key={e} type="button" className={e === block.props.icon ? 'on' : ''} aria-label={e} onClick={() => { set({ icon: e }); setOpen(false); }}>{e}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div className="callout-text bn-inline-content" ref={contentRef} />
        </div>
      );
    },
  },
);
