'use client';

import Link from '@/components/i18n/LocaleLink';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { leaveTypeLabel } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import type { PendingLeaveItem } from '@/types';
import DashboardSection from './DashboardSection';

interface PendingApprovalsProps {
  items: PendingLeaveItem[];
  total: number;
  className?: string;
}

export default function PendingApprovals({ items, total, className }: PendingApprovalsProps) {
  const display = useDisplay();
  const { t } = display;

  return (
    <DashboardSection
      id="pending-requests"
      title={t('dashboard.pendingTitle')}
      description={
        total > items.length
          ? t('dashboard.pendingShowing', { shown: items.length, total })
          : t('dashboard.pendingDescription')
      }
      className={className}
      action={
        <Link href="/leave" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
          {t('dashboard.viewAll')}
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="py-8 text-center text-slate-400">
          {t('dashboard.pendingEmpty')}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{item.employeeName}</p>
                <p className="text-sm text-slate-500">
                  {leaveTypeLabel(item.type, display)} ·{' '}
                  {formatDayRange(item.startDate, item.endDate, display)} · {item.days}{' '}
                  {t(item.days === 1 ? 'count.days.one' : 'count.days.other')}
                </p>
                <p className="truncate text-xs text-slate-400" title={item.reason}>
                  {item.reason}
                </p>
              </div>
              <span className="badge badge-warning shrink-0 self-start sm:self-center">
                {item.awaiting
                  ? t('dashboard.waitingFor', { name: item.awaiting })
                  : t('dashboard.waitingForManager')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}
