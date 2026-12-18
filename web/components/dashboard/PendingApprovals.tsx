import Link from '@/components/i18n/LocaleLink';
import { LEAVE_TYPE_LABELS } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import type { PendingLeaveItem } from '@/types';
import DashboardSection from './DashboardSection';

interface PendingApprovalsProps {
  items: PendingLeaveItem[];
  total: number;
  className?: string;
}

export default function PendingApprovals({ items, total, className }: PendingApprovalsProps) {
  return (
    <DashboardSection
      id="pending-requests"
      title="Pending requests"
      description={
        total > items.length
          ? `Showing ${items.length} of ${total} requests`
          : 'Leave requests waiting for a manager'
      }
      className={className}
      action={
        <Link href="/leave" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
          View all
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="py-8 text-center text-slate-400">You&apos;re all caught up</p>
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
                  {LEAVE_TYPE_LABELS[item.type]} · {formatDayRange(item.startDate, item.endDate)} · {item.days}{' '}
                  {item.days === 1 ? 'day' : 'days'}
                </p>
                <p className="truncate text-xs text-slate-400" title={item.reason}>
                  {item.reason}
                </p>
              </div>
              <span className="badge badge-warning shrink-0 self-start sm:self-center">
                {item.awaiting ? `Waiting for ${item.awaiting}` : 'Waiting for a manager'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DashboardSection>
  );
}
