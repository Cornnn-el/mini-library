const BY_LANGUAGE: Record<string, string> = {
  ja: 'japan', ko: 'japan', zh: 'japan',
  it: 'mediterranean', es: 'mediterranean', fr: 'mediterranean', pt: 'mediterranean', el: 'mediterranean',
  de: 'german', nl: 'german', en: 'german',
};

/** Theme the New island form starts with. Topic islands and languages not listed here take the active island's theme. */
export function defaultThemeId(kind: 'language' | 'topic', languageCode: string, activeThemeId: string): string {
  return (kind === 'language' && BY_LANGUAGE[languageCode]) || activeThemeId;
}

/** Theme after the kind or language changed: once the person picked a theme themselves (`touched`), it stays. */
export const themeAfterChange = (touched: boolean, current: string, kind: 'language' | 'topic', languageCode: string, activeThemeId: string) =>
  touched ? current : defaultThemeId(kind, languageCode, activeThemeId);
