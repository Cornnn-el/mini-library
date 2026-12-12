import { Icon } from '../icons/Icon';

/** The icon a person chose for a page (an emoji), or the plain page icon when none was chosen. */
export function PageGlyph({ icon, size = 16 }: { icon?: string | null; size?: number }) {
  return icon ? <span className="page-glyph" aria-hidden="true">{icon}</span> : <Icon name="page" size={size} className="page-glyph" />;
}
