import type { Metadata } from 'next';
import { Cairo, Fira_Code, Outfit } from 'next/font/google';
import type { ReactNode } from 'react';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/locale';
import './globals.css';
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

export const metadata: Metadata = {
  title: {
    default: 'Employee Management System',
    template: '%s — Employee MS',
  },
  description:
    'Secure internal dashboard for employee attendance tracking, leave applications, profile management, and payroll payslips.',
  robots: { index: false, follow: false },
  openGraph: {
    title: 'Employee Management System',
    description: 'Secure internal HR portal for tracking workforce productivity.',
    type: 'website',
  },
};

/**
 * Puts the chosen language on `<html>` before the first paint, so a reader who
 * picked Arabic never sees the page laid out left to right for a frame. It only
 * ever writes the two attributes below, from a key this file owns.
 */
const bootLocaleScript = `(function(){try{if(localStorage.getItem(${JSON.stringify(
  LOCALE_STORAGE_KEY,
)})==='ar'){var r=document.documentElement;r.lang='ar';r.dir='rtl';r.dataset.locale='ar';}}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${firaCode.variable} ${cairo.variable}`}
      suppressHydrationWarning
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: bootLocaleScript }} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
