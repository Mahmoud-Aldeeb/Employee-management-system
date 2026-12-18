'use client';

import { PalmtreeIcon } from 'lucide-react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { leaveTypeLabel } from '@/lib/constants';
import { dayFromKey } from '@/lib/dates';
import { formatDayMonth } from '@/lib/i18n/format';
import type { WhosOutItem } from '@/types';
import DashboardSection from './DashboardSection';

export default function WhosOut({ items }: { items: WhosOutItem[] }) {
  const display = useDisplay();
  const { locale, t } = display;

  return (
    <DashboardSection
      id="whos-out"
      title={t('dashboard.whosOutTitle')}
      description={
        items.length > 0
          ? t('dashboard.whosOutCount', { count: items.length })
          : undefined
      }
    >
      {items.length === 0 ? (
        <p className="py-6 text-center text-slate-400">
          {t('dashboard.whosOutEmpty')}
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <PalmtreeIcon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{item.employeeName}</p>
                <p className="text-xs text-slate-500">
                  {leaveTypeLabel(item.type, display)} ·{' '}
                  {t('dashboard.whosOutUntil', {
                    date: formatDayMonth(locale, dayFromKey(item.endDate)),
                  })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}
