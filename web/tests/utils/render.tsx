import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import LocaleProvider from '@/components/i18n/LocaleProvider';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/locale';
import { setLocale } from '@/lib/i18n/locale-store';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
}

/**
 * Renders one component in a language. English unless a test asks otherwise,
 * and every render resets the choice so tests cannot leak into each other.
 *
 * The providers go in as `wrapper` so a `rerender` keeps them.
 */
export function renderWithLocale(ui: ReactElement, locale: Locale = DEFAULT_LOCALE) {
  setLocale(locale);
  return render(ui, { wrapper: LocaleProvider });
}

export function renderWithClient(ui: ReactElement, locale: Locale = DEFAULT_LOCALE) {
  setLocale(locale);
  const client = createTestQueryClient();

  return {
    client,
    ...render(ui, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>
          <LocaleProvider>{children}</LocaleProvider>
        </QueryClientProvider>
      ),
    }),
  };
}
