import type { Metadata } from 'next';
import { Cairo, Fira_Code, Outfit } from 'next/font/google';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { LOCALES, LOCALE_DIRECTION, isLocale, type Locale } from '@/lib/i18n/locale';
import '../globals.css';
import Providers from './providers';

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
});

const firaCode = Fira_Code({
  subsets: ['latin'],
  variable: '--font-fira-code',
  display: 'swap',
});

/**
 * Arabic needs a font that draws it properly, and only Arabic pages should pay
 * for it: `preload` is off and globals.css applies it under `html[lang="ar"]`,
 * so an English visitor never downloads the file.
 */
const cairo = Cairo({
  subsets: ['arabic'],
  variable: '--font-cairo',
  display: 'swap',
  preload: false,
});

type LocaleParams = { params: Promise<{ locale: string }> };

/** Both languages are known at build time, so every page can be rendered for each. */
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

/** The tab title follows the language too, so an Arabic reader sees Arabic. */
export async function generateMetadata({ params }: LocaleParams): Promise<Metadata> {
  const { locale } = await params;
  const arabic = locale === 'ar';

  return {
    title: {
      default: arabic ? 'نظام الموظفين' : 'Employee Management System',
      template: arabic ? '%s — نظام الموظفين' : '%s — Employee MS',
    },
    description: arabic
      ? 'لوحة داخلية آمنة لمتابعة الحضور والإجازات وبيانات الموظفين وكشوف المرتب.'
      : 'Secure internal dashboard for employee attendance tracking, leave applications, profile management, and payroll payslips.',
    robots: { index: false, follow: false },
    openGraph: {
      title: arabic ? 'نظام الموظفين' : 'Employee Management System',
      description: arabic
        ? 'بوابة موارد بشرية داخلية لمتابعة إنتاجية فريق العمل.'
        : 'Secure internal HR portal for tracking workforce productivity.',
      type: 'website',
    },
  };
}

/**
 * The root layout, one per language: `lang` and `dir` come from the address
 * the visitor opened, so the first paint is already the right way round and
 * the page never flashes English on its way to Arabic.
 */
export default async function LocaleLayout({
  children,
  params,
}: LocaleParams & { children: ReactNode }) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;

  return (
    <html
      lang={locale}
      dir={LOCALE_DIRECTION[locale]}
      data-locale={locale}
      className={`${outfit.variable} ${firaCode.variable} ${cairo.variable}`}
      suppressHydrationWarning
    >
      <body>
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
