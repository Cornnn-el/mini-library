import { Icon } from '../../icons/Icon';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useEscLayer } from './useEscLayer';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** 'side' = panel on the right (quick reference); default is centered. */
  variant?: 'center' | 'side' | 'small';
}

const FOCUSABLE = 'a[href], button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Modal dialog: Esc and backdrop close it, Tab stays inside, focus returns to where it was. */
export function Dialog({ title, onClose, children, footer, variant = 'center' }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useEscLayer(true, onClose);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>('.dlg-body input:not([type="file"]), .dlg-body select, .dlg-body textarea') ?? box.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => { if (before?.isConnected) before.focus(); };
  }, []);

  const trap = (e: React.KeyboardEvent) => {
    e.stopPropagation(); // keep typing away from the 3D world and other key handlers
    if (e.key !== 'Tab' || !box.current) return;
    const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  return (
    <div className={`dlg-back ${variant}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg" role="dialog" aria-modal="true" aria-labelledby={id} ref={box} onKeyDown={trap}>
        <header className="dlg-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={18} /></button>
        </header>
        <div className="dlg-body">{children}</div>
        {footer && <footer className="dlg-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }: {
  title: string; message: ReactNode; confirmLabel: string; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Dialog
      variant="small"
      title={title}
      onClose={onCancel}
      footer={<>
        <button type="button" className="btn" onClick={onCancel} data-autofocus>Cancel</button>
        <button type="button" className="btn danger" onClick={onConfirm}>{confirmLabel}</button>
      </>}
    >
      <p className="dlg-msg">{message}</p>
    </Dialog>
  );
}
