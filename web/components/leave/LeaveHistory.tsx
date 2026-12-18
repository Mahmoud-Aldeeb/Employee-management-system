'use client';

import { CheckIcon, XIcon } from 'lucide-react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import {
  LEAVE_STATUS_BADGE,
  cancellationDetail,
  statusDetail,
  toTrackable,
  type TrackableLeave,
} from '@/lib/approvals';
import { formatDayRange } from '@/lib/dates';
import { leaveTypeLabel } from '@/lib/constants';
import { formatNumber } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { LeaveApplication, LeaveStatus } from '@/types';
import type { CancelTarget } from './CancelLeaveModal';

const STATUS_KEY: Record<LeaveStatus, MessageKey> = {
  APPROVED: 'status.badge.APPROVED',
  REJECTED: 'status.badge.REJECTED',
  PENDING: 'status.badge.PENDING',
  CANCELLED: 'status.badge.CANCELLED',
};

interface LeaveHistoryProps {
  leaves: LeaveApplication[];
  isAdmin: boolean;
  onTrack: (leave: TrackableLeave) => void;
  onCancel?: (target: CancelTarget) => void;
  onDecideCancellation?: (
    leave: LeaveApplication,
    status: 'APPROVED' | 'REJECTED',
  ) => void;
  onDecide?: (leave: LeaveApplication, status: 'APPROVED' | 'REJECTED') => void;
}

export default function LeaveHistory({
  leaves,
  isAdmin,
  onTrack,
  onCancel,
  onDecideCancellation,
  onDecide,
}: LeaveHistoryProps) {
  const display = useDisplay();
  const { t, locale } = display;

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              {isAdmin && <th>{t('leaveHistory.employee')}</th>}
              <th>{t('leaveHistory.type')}</th>
              <th>{t('leaveHistory.dates')}</th>
              <th className="hidden md:table-cell">{t('leaveHistory.reason')}</th>
              <th>{t('leaveHistory.status')}</th>
              <th>
                <span className="sr-only">{t('leaveHistory.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {leaves.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-slate-400">
                  {t('leaveHistory.empty')}
                </td>
              </tr>
            ) : (
              leaves.map((leave) => {
                const detail = statusDetail(leave, display);
                const cancelling = cancellationDetail(leave, display);
                const name = leave.employee
                  ? `${leave.employee.firstName} ${leave.employee.lastName}`
                  : t('leave.thisEmployee');

                return (
                  <tr key={leave._id}>
                    {isAdmin && (
                      <td className="whitespace-nowrap text-slate-900">
                        {leave.employee
                          ? `${leave.employee.firstName} ${leave.employee.lastName}`
                          : '—'}
                      </td>
                    )}
                    <td>
                      <span className="badge whitespace-nowrap bg-slate-100 text-slate-600">{leaveTypeLabel(leave.type, display)}</span>
                    </td>
                    <td className="text-xs text-slate-500">
                      <span className="whitespace-nowrap">
                        {formatDayRange(leave.startDate, leave.endDate, display)}
                        {leave.days !== undefined && (
                          <span className="ms-1 text-slate-400">
                            ·{' '}
                            {leave.days === 1
                              ? t('days.one', { count: formatNumber(locale, 1) })
                              : t('days.other', { count: formatNumber(locale, leave.days) })}
                          </span>
                        )}
                      </span>
                      <p className="mt-1 line-clamp-2 md:hidden">{leave.reason}</p>
                    </td>
                    <td className="hidden max-w-xs truncate text-slate-500 md:table-cell" title={leave.reason}>
                      {leave.reason}
                    </td>
                    <td>
                      <span className={`badge ${LEAVE_STATUS_BADGE[leave.status]}`}>
                        {t(STATUS_KEY[leave.status])}
                      </span>
                      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
                      {cancelling && (
                        <p className="mt-1 text-xs text-slate-500">{cancelling}</p>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {!isAdmin && leave.canWithdraw && onCancel && (
                          <button
                            type="button"
                            onClick={() =>
                              onCancel({
                                id: leave._id,
                                mode: 'withdraw',
                                type: leave.type,
                                startDate: leave.startDate,
                                endDate: leave.endDate,
                                days: leave.days,
                              })
                            }
                            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-rose-200 hover:text-rose-600"
                          >
                            {t('leaveHistory.withdraw')}
                          </button>
                        )}
                        {!isAdmin && leave.canRequestCancellation && onCancel && (
                          <button
                            type="button"
                            onClick={() =>
                              onCancel({
                                id: leave._id,
                                mode: 'cancellation',
                                type: leave.type,
                                startDate: leave.startDate,
                                endDate: leave.endDate,
                                days: leave.days,
                              })
                            }
                            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                          >
                            {t('leaveHistory.cancel')}
                          </button>
                        )}
                        {isAdmin && leave.status === 'PENDING' && onDecide && (
                          <>
                            <button
                              type="button"
                              aria-label={t('leaveHistory.approveFor', { name })}
                              onClick={() => onDecide(leave, 'APPROVED')}
                              className="flex size-9 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 transition-colors hover:bg-emerald-100"
                            >
                              <CheckIcon className="size-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={t('leaveHistory.rejectFor', { name })}
                              onClick={() => onDecide(leave, 'REJECTED')}
                              className="flex size-9 items-center justify-center rounded-md bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100"
                            >
                              <XIcon className="size-4" />
                            </button>
                          </>
                        )}
                        {isAdmin && leave.canDecideCancellation && onDecideCancellation && (
                          <>
                            <button
                              type="button"
                              aria-label={t('leaveHistory.approveCancellation')}
                              onClick={() => onDecideCancellation(leave, 'APPROVED')}
                              className="flex size-9 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 transition-colors hover:bg-emerald-100"
                            >
                              <CheckIcon className="size-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={t('leaveHistory.rejectCancellation')}
                              onClick={() => onDecideCancellation(leave, 'REJECTED')}
                              className="flex size-9 items-center justify-center rounded-md bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100"
                            >
                              <XIcon className="size-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onTrack(toTrackable(leave))}
                          className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                        >
                          {t('leaveHistory.track')}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
