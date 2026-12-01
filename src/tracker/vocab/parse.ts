import type { Article, VocabType } from '../../db/db';

export interface Parsed {
  lemma: string;
  type: VocabType;
  article?: Article;
  plural?: string;
  reflexive?: boolean;
  /** A lowercase single word ending in -en: offer "verb" as a chip, never force it. */
  suggestVerb: boolean;
}

export const capFirst = (s: string) => (s ? s.charAt(0).toLocaleUpperCase('de') + s.slice(1) : s);

/** Quick-add on islands without smart parsing: the text is the word, exactly as typed. */
export function plainParse(raw: string): Parsed | null {
  const lemma = raw.trim().replace(/\s+/g, ' ');
  return lemma ? { lemma, type: 'other', suggestVerb: false } : null;
}

/** Smart parsing of the quick-add German field. */
export function parseGerman(raw: string): Parsed | null {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (!s) return null;

  const art = /^(der|die|das)\s+(.+)$/i.exec(s);
  if (art) {
    let rest = art[2];
    let plural: string | undefined;
    const pl = /^(.+?)\s*,\s*(?:die\s+)?(.+)$/i.exec(rest); // "Tisch, die Tische"
    if (pl) { rest = pl[1]; plural = capFirst(pl[2].trim()); }
    return { lemma: capFirst(rest.trim()), type: 'noun', article: art[1].toLowerCase() as Article, plural, suggestVerb: false };
  }

  const refl = /^sich\s+(\S+)$/i.exec(s);
  if (refl) {
    const lemma = refl[1].toLocaleLowerCase('de');
    return { lemma, type: 'other', reflexive: true, suggestVerb: /^.{2,}en$/.test(lemma) };
  }

  const lower = s === s.toLocaleLowerCase('de');
  return { lemma: s, type: 'other', suggestVerb: !s.includes(' ') && lower && /^.{2,}en$/.test(s) };
}
