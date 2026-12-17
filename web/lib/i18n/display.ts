import { DEFAULT_LOCALE, type Locale } from './locale';
import { createTranslator, englishTranslator, type Translator } from './translate';

/**
 * The two things a display helper needs: which language to write in, and the
 * words to write it with.
 *
 * Helpers such as `getWorkingHoursDisplay` take a `Display` so the screens that
 * are not translated yet keep calling them with no argument and stay English.
 */
export interface Display {
  locale: Locale;
  t: Translator;
}

export const ENGLISH_DISPLAY: Display = {
  locale: DEFAULT_LOCALE,
  t: englishTranslator,
};

export function createDisplay(locale: Locale): Display {
  return { locale, t: createTranslator(locale) };
}
