'use client';

import Link from '@/components/i18n/LocaleLink';
import { useCurrency } from '@/components/CurrencyProvider';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { formatMoney } from '@/lib/format';
import { formatMonth } from '@/lib/i18n/format';
import type { Payslip } from '@/types';
import DashboardSection from './DashboardSection';

export default function LatestPayslipCard({ payslip }: { payslip: Payslip | null }) {
  const currency = useCurrency();
  const { locale, t } = useDisplay();

  return (
    <DashboardSection
      id="latest-payslip"
      title={t('dashboard.latestPayslipTitle')}
      description={
        payslip
          ? formatMonth(locale, new Date(payslip.year, payslip.month - 1))
          : t('dashboard.latestPayslipNone')
      }
    >
      {payslip ? (
        <>
          <p className="text-3xl font-bold tracking-tight text-slate-900">
            {formatMoney(payslip.netSalary, currency)}
          </p>
          <p className="mt-1 text-sm text-slate-500">{t('dashboard.netSalary')}</p>
        </>
      ) : (
        <p className="text-slate-500">{t('dashboard.noPayslips')}</p>
      )}
      <Link
        href="/payslips"
        className="mt-4 inline-flex text-sm font-medium text-indigo-600 hover:text-indigo-700"
      >
        {t('dashboard.viewAllPayslips')}
      </Link>
    </DashboardSection>
  );
}
