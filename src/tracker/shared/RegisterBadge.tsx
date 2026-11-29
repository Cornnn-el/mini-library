import type { Register } from '../../db/db';
import { REGISTERS } from './constants';

/** Small badge: formal / neutral / informal. Shown only when the word has a register. */
export function RegisterBadge({ register }: { register?: Register }) {
  if (!register) return null;
  const label = REGISTERS.find((r) => r.id === register)?.label ?? register;
  return <span className={`pill reg reg-${register}`} title={`Register: ${label}`}>{label}</span>;
}
