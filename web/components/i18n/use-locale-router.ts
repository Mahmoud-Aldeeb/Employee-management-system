'use client';

import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { withLocale } from '@/lib/i18n/paths';
import { useLocale } from './LocaleProvider';

/**
 * The app's router, with the language kept in every address it writes, so
 * `router.push('/payslips')` lands on `/ar/payslips` for an Arabic reader.
 */
export function useLocaleRouter() {
  const router = useRouter();
  const { locale } = useLocale();

  return useMemo(
    () => ({
      push: (href: string) => router.push(withLocale(locale, href)),
      replace: (href: string) => router.replace(withLocale(locale, href)),
      back: () => router.back(),
      forward: () => router.forward(),
      refresh: () => router.refresh(),
      prefetch: (href: string) => router.prefetch(withLocale(locale, href)),
    }),
    [router, locale],
  );
}
