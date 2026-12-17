import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';
import { useLocale } from '@/components/i18n/LocaleProvider';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/locale';
import { renderWithLocale } from '../utils/render';

function Probe() {
  const { t, locale, direction } = useLocale();

  return (
    <div>
      <p data-testid="title">{t('attendance.title')}</p>
      <p data-testid="state">{`${locale}/${direction}`}</p>
      <LanguageSwitcher />
    </div>
  );
}

function documentState() {
  const root = document.documentElement;
  return { lang: root.lang, dir: root.dir, stored: window.localStorage.getItem(LOCALE_STORAGE_KEY) };
}

describe('the language of the app', () => {
  it('starts in English and reads left to right', () => {
    renderWithLocale(<Probe />);

    expect(screen.getByTestId('title')).toHaveTextContent('Attendance');
    expect(screen.getByTestId('state')).toHaveTextContent('en/ltr');
    expect(documentState()).toEqual({ lang: 'en', dir: 'ltr', stored: 'en' });
  });

  it('switches the whole document to Arabic and remembers the choice', async () => {
    const user = userEvent.setup();
    renderWithLocale(<Probe />);

    await user.click(screen.getByRole('button', { name: 'Switch to العربية' }));

    expect(screen.getByTestId('title')).toHaveTextContent('الحضور');
    expect(screen.getByTestId('state')).toHaveTextContent('ar/rtl');
    expect(documentState()).toEqual({ lang: 'ar', dir: 'rtl', stored: 'ar' });
  });

  it('offers the way back in the other language', async () => {
    const user = userEvent.setup();
    renderWithLocale(<Probe />, 'ar');

    await user.click(screen.getByRole('button', { name: 'التبديل إلى English' }));

    expect(screen.getByTestId('title')).toHaveTextContent('Attendance');
    expect(documentState()).toEqual({ lang: 'en', dir: 'ltr', stored: 'en' });
  });
});
