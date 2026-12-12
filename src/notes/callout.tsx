import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createReactBlockSpec } from '@blocknote/react';
import { Icon, type IconName } from '../icons/Icon';
import { useEscLayer } from '../tracker/shared/useEscLayer';

export const CALLOUT_VARIANTS = ['info', 'tip', 'warning', 'rule', 'example'] as const;
export type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];
export const VARIANT_LABEL: Record<CalloutVariant, string> = { info: 'Info', tip: 'Tip', warning: 'Warning', rule: 'Grammar rule', example: 'Example' };
/** Line icon of each variant. A callout shows it until the person picks an emoji of their own. */
export const VARIANT_ICON: Record<CalloutVariant, IconName> = { info: 'info', tip: 'tip', warning: 'warning', rule: 'rule', example: 'example' };
/** The emoji earlier versions stored as the default icon; they count as "no choice made". */
const LEGACY_DEFAULT: Record<CalloutVariant, string> = { info: 'ℹ️', tip: '💡', warning: '⚠️', rule: '📏', example: '✏️' };
/** The emoji a person picked, or undefined when the callout still uses its variant icon. */
export const chosenEmoji = (variant: CalloutVariant, icon: string) => (!icon || icon === LEGACY_DEFAULT[variant] ? undefined : icon);
const EMOJIS = ['💡', 'ℹ️', '⚠️', '📏', '✏️', '✅', '❗', '❓', '📌', '🔑', '📖', '🗣️', '⭐', '🚫', '🧠', '🎯'];

export const calloutBlock = createReactBlockSpec(
  {
    type: 'callout',
    propSchema: {
      variant: { default: 'info', values: [...CALLOUT_VARIANTS] },
      icon: { default: '' },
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
      // Open upward when there is no room below, and put focus inside so the keyboard can reach the buttons.
      const [up, setUp] = useState(false);
      useLayoutEffect(() => {
        if (!open) { setUp(false); return; }
        const pop = root.current?.querySelector<HTMLElement>('.callout-pop');
        if (!pop) return;
        const r = pop.getBoundingClientRect();
        if (!up && r.bottom > window.innerHeight - 8 && r.height + 46 < root.current!.getBoundingClientRect().bottom) setUp(true);
        if (!up) pop.querySelector<HTMLElement>('button.on, button')?.focus({ preventScroll: true });
      }, [open, up]);
      const emoji = chosenEmoji(variant, block.props.icon);
      const set = (props: Partial<{ variant: CalloutVariant; icon: string }>) => editor.updateBlock(block, { props });
      return (
        <div className={`callout callout-${variant}`} ref={root} data-callout-variant={variant}>
          <div className="callout-side" contentEditable={false}>
            <button type="button" className="callout-icon" aria-haspopup="dialog" aria-expanded={open}
              aria-label={`${VARIANT_LABEL[variant]} callout. Change icon or type`} onClick={() => setOpen((v) => !v)}>{emoji ?? <Icon name={VARIANT_ICON[variant]} size={18} />}</button>
            {open && (
              <div className={'callout-pop' + (up ? ' up' : '')} role="dialog" aria-label="Callout icon and type">
                <div className="callout-kinds" role="group" aria-label="Type">
                  {CALLOUT_VARIANTS.map((v) => (
                    <button key={v} type="button" className={`callout-kind callout-${v}` + (v === variant ? ' on' : '')} aria-pressed={v === variant}
                      onClick={() => set({ variant: v })}><Icon name={VARIANT_ICON[v]} size={14} />{VARIANT_LABEL[v]}</button>
                  ))}
                </div>
                <div className="callout-emojis" role="group" aria-label="Icon">
                  <button type="button" className={emoji ? '' : 'on'} aria-label={`Use the ${VARIANT_LABEL[variant]} icon`} title="Default icon" onClick={() => { set({ icon: '' }); setOpen(false); }}><Icon name={VARIANT_ICON[variant]} size={18} /></button>
                  {EMOJIS.map((e) => (
                    <button key={e} type="button" className={e === emoji ? 'on' : ''} aria-label={e} onClick={() => { set({ icon: e }); setOpen(false); }}>{e}</button>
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
