'use client';

import {
  environmentManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import type { ReactNode } from 'react';
import { Toaster } from 'react-hot-toast';
import LocaleProvider from '@/components/i18n/LocaleProvider';
import type { Locale } from '@/lib/i18n/locale';

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 10 * 1000, retry: 1 },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

function getQueryClient() {
  if (environmentManager.isServer()) return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}

export default function Providers({
  children,
  locale,
}: {
  children: ReactNode;
  locale?: Locale;
}) {
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider locale={locale}>
        {children}
        <Toaster />
        <ReactQueryDevtools initialIsOpen={false} />
      </LocaleProvider>
    </QueryClientProvider>
  );
}