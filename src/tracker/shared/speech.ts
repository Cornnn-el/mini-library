import { TRACKER } from '../../config';
import type { VocabRow } from '../../db/db';

export function pickGermanVoice<T extends { lang: string }>(voices: readonly T[]): T | null {
  const norm = (v: T) => v.lang.replace('_', '-').toLowerCase();
  return voices.find((v) => norm(v) === 'de-de') ?? voices.find((v) => norm(v) === 'de' || norm(v).startsWith('de-')) ?? null;
}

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

/** Speak German text. Only call from a click. Never speaks with a non-German voice. */
export async function speakGerman(text: string): Promise<SpeakResult> {
  if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') return 'unsupported';
  const voice = pickGermanVoice(await loadVoices(speechSynthesis));
  if (!voice) return 'no-voice';
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  u.voice = voice;
  u.rate = TRACKER.speechRate;
  speechSynthesis.speak(u);
  return 'ok';
}
