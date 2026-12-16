import { Suspense, type ReactNode } from 'react';
import CurrencyProvider from '@/components/CurrencyProvider';
import Loading from '@/components/Loading';
import RequireAuth from '@/components/RequireAuth';

export default function PrintLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<Loading />}>
      <RequireAuth>
        <CurrencyProvider>{children}</CurrencyProvider>
      </RequireAuth>
    </Suspense>
  );
}
