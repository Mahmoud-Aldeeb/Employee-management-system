import { DEFAULT_LOCALE, type Locale } from './locale';
import { MESSAGES, type MessageKey } from './messages';

/** Values that fill the `{name}` holes in a message. */
export type TranslateVars = Record<string, string | number>;

/** One language's words, ready to read. */
export type Translator = (key: MessageKey, vars?: TranslateVars) => string;

const HOLE = /\{(\w+)\}/g;

/**
 * The message in `locale`, with `{name}` holes filled from `vars`.
 *
 * A hole with no value is left alone rather than printed as "undefined", and a
 * key the language is missing falls back to English.
 */
export function translate(locale: Locale, key: MessageKey, vars?: TranslateVars): string {
  const message = MESSAGES[locale]?.[key] ?? MESSAGES[DEFAULT_LOCALE][key] ?? key;
  if (!vars) return message;

  return message.replace(HOLE, (hole, name: string) =>
    name in vars ? String(vars[name]) : hole,
  );
}

export function createTranslator(locale: Locale): Translator {
  return (key, vars) => translate(locale, key, vars);
}

/** English, for the code that has no locale of its own to read from. */
export const englishTranslator: Translator = createTranslator(DEFAULT_LOCALE);
