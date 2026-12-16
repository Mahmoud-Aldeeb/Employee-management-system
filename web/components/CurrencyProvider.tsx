'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useCompanySettings } from '@/hooks/use-company-settings';
import { DEFAULT_CURRENCY } from '@/lib/format';

const CurrencyContext = createContext<string>(DEFAULT_CURRENCY);

/** The currency every amount on screen is written in. */
export function useCurrency() {
  return useContext(CurrencyContext);
}

/** Follows the company settings, and writes EGP until they load. */
export default function CurrencyProvider({ children }: { children: ReactNode }) {
  const { data } = useCompanySettings();

  return (
    <CurrencyContext.Provider value={data?.currency ?? DEFAULT_CURRENCY}>
      {children}
    </CurrencyContext.Provider>
  );
}
