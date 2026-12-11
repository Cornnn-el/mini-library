import { useEffect, useState } from 'react';
import { db, type VocabRow } from '../db/db';
import { useVocab } from '../tracker/vocab/store';
import { VocabEditor } from '../tracker/vocab/VocabEditor';

/** The word editor over the Notes tab, opened from a word chip or the search palette. */
export function WordDrawer({ wordId, onClose }: { wordId: string; onClose: () => void }) {
  const [word, setWord] = useState<VocabRow | null | undefined>();
  useEffect(() => {
    void useVocab.getState().load(); // the editor checks duplicates and saves through the vocab store
    let alive = true;
    void db.vocab.get(wordId).then((w) => { if (alive) setWord(w ?? null); });
    return () => { alive = false; };
  }, [wordId]);
  useEffect(() => { if (word === null) onClose(); }, [word, onClose]); // the word was deleted
  if (!word) return null;
  return <VocabEditor word={word} onClose={onClose} />;
}
