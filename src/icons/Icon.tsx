import './icons.css';
import { iconMarkup, VIEWBOX, type IconName } from './registry';

export type { IconName };

/** A line icon that takes its colour from the surrounding text. Decorative unless `label` is given. */
export function Icon({ name, size = 16, label, className }: { name: IconName; size?: number; label?: string; className?: string }) {
  return (
    <svg
      className={'icon' + (className ? ' ' + className : '')} width={size} height={size} viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`} fill="none"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false"
      dangerouslySetInnerHTML={{ __html: iconMarkup(name) }}
    />
  );
}
