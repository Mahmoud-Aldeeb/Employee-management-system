'use client';

import { PalmtreeIcon } from 'lucide-react';
import DashboardSection from '@/components/dashboard/DashboardSection';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { leaveTypeLabel } from '@/lib/constants';
import { dayFromKey, formatDayRange } from '@/lib/dates';
import type { Display } from '@/lib/i18n/display';
import { formatDayLabel, formatNumber } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { LeaveBalance, LeaveTier, UpcomingLeave } from '@/types';

const TIER_KEYS: Record<LeaveTier, MessageKey> = {
  'first-year': 'balance.tier.first-year',
  standard: 'balance.tier.standard',
  senior: 'balance.tier.senior',
};

function days(count: number, { locale, t }: Display) {
  return count === 1
    ? t('days.one', { count: formatNumber(locale, 1) })
    : t('days.other', { count: formatNumber(locale, count) });
}

interface LeaveBalanceCardProps {
  balance: LeaveBalance;
  upcoming?: UpcomingLeave | null;
  className?: string;
}

export default function LeaveBalanceCard({ balance, upcoming, className }: LeaveBalanceCardProps) {
  const display = useDisplay();
  const { t, locale } = display;
  const used = balance.taken + balance.pending;
  const percent =
    balance.entitlement > 0 ? Math.min(100, Math.round((used / balance.entitlement) * 100)) : 0;

  const rows = [
    { label: t('balance.taken'), value: days(balance.taken, display) },
    { label: t('balance.pending'), value: days(balance.pending, display) },
    {
      label: t('balance.casualLeft'),
      value: t('balance.casualOf', {
        remaining: formatNumber(locale, balance.casual.remaining),
        limit: formatNumber(locale, balance.casual.limit),
      }),
    },
    { label: t('balance.sickTaken'), value: days(balance.sickTaken, display) },
  ];

  return (
    <DashboardSection
      id="leave-balance"
      title={t('balance.title')}
      description={t('balance.subtitle', {
        year: String(balance.year),
        tier: balance.tier ? t(TIER_KEYS[balance.tier]) : t('balance.notStarted'),
      })}
      className={className}
    >
      <p className="text-3xl font-bold tracking-tight text-slate-900">
        {formatNumber(locale, Math.max(0, balance.remaining))}{' '}
        <span className="text-sm font-normal text-slate-400">
          {t('balance.daysLeft', { entitlement: formatNumber(locale, balance.entitlement) })}
        </span>
      </p>
      <div
        role="progressbar"
        aria-label={t('balance.usedAria')}
        aria-valuenow={used}
        aria-valuemin={0}
        aria-valuemax={balance.entitlement}
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"
      >
        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${percent}%` }} />
      </div>

      <dl className="mt-4 space-y-3 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between">
            <dt className="text-slate-500">{row.label}</dt>
            <dd className="font-medium text-slate-900">{row.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 text-xs text-slate-400">{t('balance.casualNote')}</p>

      {balance.allowance && (
        <p className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
          {t('balance.allowanceSet', {
            reason: balance.allowance.reason,
            name: balance.allowance.setBy,
          })}
        </p>
      )}

      {!balance.annualAvailable && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
          {t('balance.annualFrom', {
            date: formatDayLabel(locale, dayFromKey(balance.annualAvailableFrom)),
          })}
        </p>
      )}

      {upcoming !== undefined && (
        <div className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          {upcoming ? (
            <>
              <p className="flex items-center gap-2 font-medium text-slate-800">
                <PalmtreeIcon className="size-4 text-slate-400" /> {t('balance.next')}
              </p>
              <p className="mt-1 text-slate-500">
                {leaveTypeLabel(upcoming.type, display)} ·{' '}
                {formatDayRange(upcoming.startDate, upcoming.endDate, display)}
              </p>
            </>
          ) : (
            <p className="text-slate-500">{t('balance.none')}</p>
          )}
        </div>
      )}
    </DashboardSection>
  );
}