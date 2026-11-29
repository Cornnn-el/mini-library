import type { Article, CardRow, VocabRow } from '../../db/db';

export interface AnswerCheck { ok: boolean; exact: boolean; /** The correct form, set when the answer was accepted but not spelled exactly. */ correction?: string }

const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
/** Lenient form: lowercase, umlauts and ß written out (ä = ae, ß = ss). */
const lenient = (s: string) =>
  clean(s).toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

/** Compare a typed answer with the accepted ones. Lenient mode accepts ae/oe/ue/ss and ignores case. */
export function checkAnswer(typed: string, accepted: string[], isLenient: boolean): AnswerCheck {
  const t = clean(typed);
  if (!t) return { ok: false, exact: false };
  if (accepted.some((a) => clean(a) === t)) return { ok: true, exact: true };
  if (isLenient) {
    const hit = accepted.find((a) => lenient(a) === lenient(t));
    if (hit) return { ok: true, exact: false, correction: clean(hit) };
  }
  return { ok: false, exact: false };
}

/** What counts as correct when the meaning is shown and the German word is typed. */
export function acceptableAnswers(v: VocabRow): string[] {
  if (v.type === 'noun' && v.article) return [`${v.article} ${v.lemma}`, v.lemma];
  if (v.type === 'verb' && v.verb?.reflexive) return [v.lemma, `sich ${v.lemma}`];
  return [v.lemma];
}

export type ClozePart = { text: string } | { blank: string[] };
export function parseCloze(text: string): { parts: ClozePart[]; blanks: string[][] } {
  const parts: ClozePart[] = [];
  const blanks: string[][] = [];
  let last = 0;
  for (const m of text.matchAll(/\{\{([^{}]+)\}\}/g)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    const alts = m[1].split('|').map((x) => x.trim()).filter(Boolean);
    parts.push({ blank: alts });
    blanks.push(alts);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return { parts, blanks };
}

export type CardSpec =
  | { mode: 'flip' }
  | { mode: 'type'; accept: string[] }
  | { mode: 'article'; answer: Article }
  | { mode: 'cloze'; parts: ClozePart[]; blanks: string[][]; tr?: string };

/** How a card is answered. Falls back to self-rating if the word changed so the card no longer fits. */
export function cardSpec(c: CardRow, v: VocabRow): CardSpec {
  if (c.kind === 'production') return { mode: 'type', accept: acceptableAnswers(v) };
  if (c.kind === 'article' && v.article) return { mode: 'article', answer: v.article };
  if (c.kind === 'cloze') {
    const ex = v.examples[c.clozeIndex ?? -1];
    const cz = ex && parseCloze(ex.de);
    if (cz && cz.blanks.length) return { mode: 'cloze', parts: cz.parts, blanks: cz.blanks, tr: ex.tr };
  }
  return { mode: 'flip' };
}
