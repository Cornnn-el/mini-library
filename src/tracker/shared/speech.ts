import { TRACKER } from '../../config';
import type { VocabRow } from '../../db/db';

/** Exact tag first (es-ES), then any voice of the same language (es-MX). Never a voice of another language. */
export function pickVoice<T extends { lang: string }>(voices: readonly T[], tag: string): T | null {
  const norm = (s: string) => s.replace('_', '-').toLowerCase();
  const want = norm(tag), primary = want.split('-')[0];
  return voices.find((v) => norm(v.lang) === want) ?? voices.find((v) => { const l = norm(v.lang); return l === primary || l.startsWith(primary + '-'); }) ?? null;
}
export const pickGermanVoice = <T extends { lang: string }>(voices: readonly T[]) => pickVoice(voices, 'de-DE');

/** Nouns are read with their article so the gender is heard too. */
export const speechText = (v: Pick<VocabRow, 'lemma' | 'type' | 'article'>) =>
  v.type === 'noun' && v.article ? `${v.article} ${v.lemma}` : v.lemma;

export type SpeakResult = 'ok' | 'no-voice' | 'unsupported';

async function loadVoices(synth: SpeechSynthesis) {
  const now = synth.getVoices();
  if (now.length) return now;
  return new Promise<SpeechSynthesisVoice[]>((resolve) => {
    const done = () => resolve(synth.getVoices());
    const t = setTimeout(done, 800);
    synth.addEventListener('voiceschanged', () => { clearTimeout(t); done(); }, { once: true });
  });
}

/** Speak text in a language (BCP-47 tag). Only call from a click. Never speaks with a voice of another language. */
export async function speak(text: string, tag: string): Promise<SpeakResult> {
  if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return 'unsupported';
  const voice = pickVoice(await loadVoices(speechSynthesis), tag);
  if (!voice) return 'no-voice';
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = tag;
  u.voice = voice;
  u.rate = TRACKER.speechRate;
  speechSynthesis.speak(u);
  return 'ok';
}

export const speakGerman = (text: string) => speak(text, 'de-DE');
