import { DEFAULT_LOCALE, LOCALES, isLocale, type Locale } from './locale';

/** A link that already points somewhere outside this app is left as it is. */
function isExternal(href: string) {
  return /^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//');
}

/**
 * Puts the language in front of a path: '/payslips' becomes '/ar/payslips'.
 * A path that already carries one, a hash, or a link to another site is
 * returned untouched, so this is safe to run over every href in the app.
 */
export function withLocale(locale: Locale, href: string): string {
  if (!href || isExternal(href) || href.startsWith('#')) return href;
  const match = /^([^?#]*)(.*)$/.exec(href);
  const path = match?.[1] ?? '';
  const rest = match?.[2] ?? '';
  if (localeFromPath(path)) return href;
  const clean = path === '' ? '/' : path;
  return `/${locale}${clean === '/' ? '' : clean}${rest}`;
}

/** The language a path starts with, or null when it starts with none. */
export function localeFromPath(pathname: string): Locale | null {
  const first = pathname.split('/')[1] ?? '';
  return isLocale(first) ? first : null;
}

/** '/ar/payslips' -> '/payslips'; a path with no language is unchanged. */
export function stripLocale(pathname: string): string {
  const locale = localeFromPath(pathname);
  if (!locale) return pathname;
  const rest = pathname.slice(locale.length + 1);
  return rest === '' ? '/' : rest;
}

/**
 * Which language a visitor gets. What they chose last time wins, because a
 * person who switched to Arabic should stay there; otherwise their browser's
 * own preferences decide, in the order the browser ranked them.
 */
export function negotiateLocale(
  acceptLanguage: string | null | undefined,
  stored?: string | null,
): Locale {
  if (stored && isLocale(stored)) return stored;

  const ranked = (acceptLanguage ?? '')
    .split(',')
    .map((part) => {
      const [tag, weight] = part.trim().split(';q=');
      return { tag: (tag ?? '').trim().toLowerCase(), quality: weight ? Number(weight) : 1 };
    })
    .filter((entry) => entry.tag && Number.isFinite(entry.quality))
    .sort((a, b) => b.quality - a.quality);

  for (const { tag } of ranked) {
    const base = tag.split('-')[0];
    const match = LOCALES.find((locale) => locale === base);
    if (match) return match;
  }

  return DEFAULT_LOCALE;
}
