import { useHint } from './hint';

export function HintToast() {
  const msg = useHint((s) => s.msg);
  return <div className="hint-toast" role="status" aria-live="polite">{msg}</div>;
}
