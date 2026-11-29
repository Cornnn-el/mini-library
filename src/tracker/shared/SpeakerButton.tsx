import { useEffect, useRef } from 'react';
import type { VocabRow } from '../../db/db';
import { getFile } from '../../db/files';
import { useHint } from './hint';
import { speakGerman, speechText } from './speech';

type Speakable = Pick<VocabRow, 'lemma' | 'type' | 'article' | 'audioFileId'>;

/** Plays the attached audio if there is one, otherwise the browser's German voice. Click only, never automatic. */
export function SpeakerButton({ word, text, className = '', autoPlay = false }: { word?: Speakable; text?: string; className?: string; autoPlay?: boolean }) {
  const show = useHint((s) => s.show);
  const audio = useRef<HTMLAudioElement | null>(null);

  const play = async (quiet = false) => {
    audio.current?.pause();
    if (word?.audioFileId) {
      const row = await getFile(word.audioFileId);
      if (row) {
        const url = URL.createObjectURL(row.blob);
        const a = new Audio(url);
        audio.current = a;
        a.onended = a.onerror = () => URL.revokeObjectURL(url);
        void a.play().catch(() => URL.revokeObjectURL(url));
        return;
      }
    }
    const res = await speakGerman(text ?? (word ? speechText(word) : ''));
    if (quiet) return;
    if (res === 'no-voice') show('No German voice found on this device. Install one in your system speech settings, or attach an audio file to the word.');
    if (res === 'unsupported') show('This browser cannot read text aloud. Attach an audio file to the word instead.');
  };

  // Used by review cards when "play pronunciation automatically" is on. Never shows hints.
  useEffect(() => {
    if (autoPlay) void play(true); // eslint-disable-line react-hooks/exhaustive-deps
  }, []);

  const label = word ? `Hear ${speechText(word)}` : 'Hear pronunciation';
  return (
    <button type="button" className={'icon-btn speaker ' + className} onClick={() => void play()} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
      </svg>
    </button>
  );
}
