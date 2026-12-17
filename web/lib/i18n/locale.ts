/** Every language the app can draw itself in. */
export const LOCALES = ['en', 'ar'] as const;

export type Locale = (typeof LOCALES)[number];

/** English until someone picks otherwise. */
export const DEFAULT_LOCALE: Locale = 'en';

/** Where the browser keeps the choice, shared with the boot script in the root layout. */
export const LOCALE_STORAGE_KEY = 'ems.locale';

export const LOCALE_DIRECTION: Record<Locale, 'ltr' | 'rtl'> = {
  en: 'ltr',
  ar: 'rtl',
};

/** Each language written in itself, for the switcher. */
export const LOCALE_NAME: Record<Locale, string> = {
  en: 'English',
  ar: 'العربية',
};

/** The locale a date or number is formatted in. */
export const LOCALE_TAG: Record<Locale, string> = {
  en: 'en-GB',
  ar: 'ar-EG',
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
