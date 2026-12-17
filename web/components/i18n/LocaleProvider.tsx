'use client';

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { createDisplay, type Display } from '@/lib/i18n/display';
import { LOCALE_DIRECTION, type Locale } from '@/lib/i18n/locale';
import {
  applyDocumentLocale,
  getLocaleSnapshot,
  getServerLocaleSnapshot,
  setLocale,
  subscribeToLocale,
} from '@/lib/i18n/locale-store';

interface LocaleContextValue extends Display {
  direction: 'ltr' | 'rtl';
  setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export default function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(
    subscribeToLocale,
    getLocaleSnapshot,
    getServerLocaleSnapshot,
  );

  // The boot script in the root layout already set this before the first paint;
  // running it again keeps the document right after a switch.
  useEffect(() => {
    applyDocumentLocale(locale);
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({ ...createDisplay(locale), direction: LOCALE_DIRECTION[locale], setLocale }),
    [locale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleContextValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error('useLocale must be used inside LocaleProvider');
  return value;
}

/** The language, its direction and the words to write in it. */
export function useDisplay(): Display {
  return useLocale();
}

/** Just the words. */
export function useT() {
  return useLocale().t;
}
