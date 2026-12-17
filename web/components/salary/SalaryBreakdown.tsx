'use client';

import { format } from 'date-fns';
import { WalletIcon } from 'lucide-react';
import { useCurrency } from '@/components/CurrencyProvider';
import { formatMoney } from '@/lib/format';
import type { SalarySummary } from '@/types';

interface SalaryBreakdownProps {
  salary: SalarySummary;
  className?: string;
}

interface Row {
  label: string;
  detail: string;
  value: string;
}

export default function SalaryBreakdown({ salary, className = '' }: SalaryBreakdownProps) {
  const currency = useCurrency();
  const components = salary.components ?? [];

  // A salary written before the lines existed still shows the two figures it
  // was stored as, so the card never comes up empty.
  const rows: Row[] =
    components.length > 0
      ? components.map((component) => ({
          label: component.name,
          detail: component.detail,
          value: `${component.kind === 'EARNING' ? '+' : '-'} ${formatMoney(component.amount, currency)}`,
        }))
      : [
          ...(salary.allowances > 0
            ? [
                {
                  label: 'Allowances',
                  detail: '',
                  value: `+ ${formatMoney(salary.allowances, currency)}`,
                },
              ]
            : []),
          ...(salary.deductions > 0
            ? [
                {
                  label: 'Deductions',
                  detail: '',
                  value: `- ${formatMoney(salary.deductions, currency)}`,
                },
              ]
            : []),
        ];

  return (
    <section className={`card p-4 sm:p-6 ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <WalletIcon className="size-5 text-slate-400" /> Current Salary
        </h2>
        {salary.updatedAt && (
          <span className="text-xs text-slate-400">
            Updated {format(new Date(salary.updatedAt), 'MMM dd, yyyy')}
          </span>
        )}
      </div>
      <dl className="space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-slate-500">Basic salary</dt>
          <dd className="font-medium text-slate-900">
            {formatMoney(salary.basicSalary, currency)}
          </dd>
        </div>
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3">
            <dt className="text-slate-500">
              {row.label}
              {row.detail && (
                <span className="block text-xs text-slate-400">{row.detail}</span>
              )}
            </dt>
            <dd className="shrink-0 font-medium text-slate-900">{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
        <span className="text-slate-500">Net salary</span>
        <span className="text-lg font-bold text-slate-900">
          {formatMoney(salary.netSalary, currency)}
        </span>
      </div>
    </section>
  );
}
