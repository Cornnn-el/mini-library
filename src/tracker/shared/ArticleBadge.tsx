import type { Article } from '../../db/db';

/** Gender color is a hint only: the article text is always shown. */
export function ArticleBadge({ article }: { article?: Article }) {
  if (!article) return null;
  return <span className={`art art-${article}`}>{article}</span>;
}
