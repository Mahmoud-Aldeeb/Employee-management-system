'use client';

import { LanguagesIcon } from 'lucide-react';
import { LOCALE_NAME } from '@/lib/i18n/locale';
import { stripLocale, withLocale } from '@/lib/i18n/paths';
import { useLocale } from './LocaleProvider';

/**
 * One button that flips the app between its two languages. It shows the
 * language it will switch to, written in that language.
 */
export default function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();
  const next = locale === 'ar' ? 'en' : 'ar';

  // The language lives in the address, so switching is a move to the same page
  // under the other one. The choice is remembered for the next cold visit.
  const switchLanguage = () => {
    setLocale(next);
    if (typeof window === 'undefined') return;
    const here = `${window.location.pathname}${window.location.search}`;
    window.location.assign(withLocale(next, stripLocale(here)));
  };

  return (
    <button
      type="button"
      onClick={switchLanguage}
      aria-label={t('language.switchTo', { language: LOCALE_NAME[next] })}
      className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-[13px] font-medium text-slate-400 transition-all duration-150 hover:bg-white/6 hover:text-white ${className}`}
    >
      <LanguagesIcon className="w-4.25 h-4.25" />
      <span>{LOCALE_NAME[next]}</span>
    </button>
  );
}
