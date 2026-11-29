import { describe, expect, it } from 'vitest';
import { pickGermanVoice, speechText } from './speech';

const v = (lang: string, name = lang) => ({ lang, name });

describe('pickGermanVoice', () => {
  it('prefers de-DE, then other German voices, else null', () => {
    expect(pickGermanVoice([v('en-US'), v('de-AT', 'at'), v('de-DE', 'de')])?.name).toBe('de');
    expect(pickGermanVoice([v('en-US'), v('de_CH', 'ch')])?.name).toBe('ch');
    expect(pickGermanVoice([v('en-US'), v('id-ID')])).toBeNull();
    expect(pickGermanVoice([])).toBeNull();
  });
});

describe('speechText', () => {
  it('reads nouns with their article so the gender is heard', () => {
    expect(speechText({ lemma: 'Tisch', type: 'noun', article: 'der' })).toBe('der Tisch');
    expect(speechText({ lemma: 'gehen', type: 'verb' })).toBe('gehen');
    expect(speechText({ lemma: 'Haus', type: 'noun' })).toBe('Haus');
  });
});
