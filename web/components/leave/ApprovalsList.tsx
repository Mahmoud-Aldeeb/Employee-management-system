'use client';

import { CheckIcon, Loader2Icon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useDecideCancellation, useDecideLeave } from '@/hooks/use-leaves';
import {
  LEAVE_STATUS_BADGE,
  cancellationDetail,
  requestToTrackable,
  statusDetail,
  type TrackableLeave,
} from '@/lib/approvals';
import { formatDayRange } from '@/lib/dates';
import { leaveTypeCode } from '@/lib/constants';
import { dayFromKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { formatDayLabel } from '@/lib/i18n/format';
import { leaveTypeLabel } from '@/lib/constants';
import { formatNumber } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { ApprovalRequest, LeaveStatus } from '@/types';
import RejectLeaveModal from './RejectLeaveModal';
import RejectReasonModal from './RejectReasonModal';

const STATUS_KEY: Record<LeaveStatus, MessageKey> = {
  APPROVED: 'status.badge.APPROVED',
  REJECTED: 'status.badge.REJECTED',
  PENDING: 'status.badge.PENDING',
  CANCELLED: 'status.badge.CANCELLED',
};

interface ApprovalsListProps {
  requests: ApprovalRequest[];
  onTrack: (leave: TrackableLeave) => void;
  onAct: () => void;
}

export default function ApprovalsList({ requests, onTrack, onAct }: ApprovalsListProps) {
  const display = useDisplay();
  const { t, locale } = display;
  const decide = useDecideLeave();
  const decideCancellation = useDecideCancellation();
  const [rejecting, setRejecting] = useState<ApprovalRequest | null>(null);
  const [rejectingCancellation, setRejectingCancellation] =
    useState<ApprovalRequest | null>(null);
  const processingId = decide.isPending
    ? decide.variables?.id
    : decideCancellation.isPending
      ? decideCancellation.variables?.id
      : undefined;

  const approve = async (request: ApprovalRequest) => {
    onAct();
    try {
      if (request.waitingForCancellation) {
        await decideCancellation.mutateAsync({ id: request.id, status: 'APPROVED' });
        toast.success(t('leave.toast.cancellationApproved'));
        return;
      }
      await decide.mutateAsync({ id: request.id, status: 'APPROVED' });
      toast.success(t('leave.toast.requestApproved'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const rejectCancellation = async (note: string) => {
    if (!rejectingCancellation) return false;

    try {
      await decideCancellation.mutateAsync({
        id: rejectingCancellation.id,
        status: 'REJECTED',
        note,
      });
      toast.success(t('leave.toast.cancellationRejected'));
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              <th>{t('leaveHistory.employee')}</th>
              <th>{t('leaveHistory.type')}</th>
              <th>{t('leaveHistory.dates')}</th>
              <th className="hidden md:table-cell">{t('leaveHistory.reason')}</th>
              <th>{t('leaveHistory.status')}</th>
              <th className="text-end">{t('leaveHistory.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  {t('leaveApprovals.empty')}
                </td>
              </tr>
            ) : (
              requests.map((request) => {
                const name = request.employee?.name ?? t('leaveApprovals.unknown');
                const detail = statusDetail(request, display);
                const cancelling = cancellationDetail(request, display);
                const waiting = request.waitingForMe || request.waitingForCancellation === true;

                return (
                  <tr key={request.id}>
                    <td>
                      <p className="whitespace-nowrap text-slate-900">{name}</p>
                      {request.employee && (
                        <p className="text-xs text-slate-400">
                          {[request.employee.position, request.employee.department]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </td>
                    <td>
                      <span className="badge whitespace-nowrap bg-slate-100 text-slate-600">{leaveTypeLabel(request.type, display)}</span>
                    </td>
                    <td className="text-xs text-slate-500">
                      <span className="whitespace-nowrap">
                        {formatDayRange(request.startDate, request.endDate, display)}
                        <span className="ms-1 text-slate-400">
                          ·{' '}
                          {request.days === 1
                            ? t('days.one', { count: formatNumber(locale, 1) })
                            : t('days.other', { count: formatNumber(locale, request.days) })}
                        </span>
                      </span>
                      <p className="mt-1 line-clamp-2 md:hidden">{request.reason}</p>
                    </td>
                    <td className="hidden max-w-xs truncate text-slate-500 md:table-cell" title={request.reason}>
                      {request.reason}
                    </td>
                    <td>
                      <span className={`badge ${LEAVE_STATUS_BADGE[request.status]}`}>
                        {t(STATUS_KEY[request.status])}
                      </span>
                      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
                      {cancelling && (
                        <p className="mt-1 text-xs text-slate-500">{cancelling}</p>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        {waiting && (
                          <>
                            <button
                              type="button"
                              aria-label={
                                request.waitingForCancellation
                                  ? t('leaveApprovals.approveCancellationFor', { name })
                                  : t('leaveHistory.approveFor', { name })
                              }
                              disabled={processingId !== undefined}
                              onClick={() => approve(request)}
                              className="flex size-9 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                            >
                              {processingId === request.id ? (
                                <Loader2Icon className="size-4 animate-spin" />
                              ) : (
                                <CheckIcon className="size-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              aria-label={
                                request.waitingForCancellation
                                  ? t('leaveApprovals.rejectCancellationFor', { name })
                                  : t('leaveHistory.rejectFor', { name })
                              }
                              disabled={processingId !== undefined}
                              onClick={() => {
                                onAct();
                                if (request.waitingForCancellation) {
                                  setRejectingCancellation(request);
                                } else {
                                  setRejecting(request);
                                }
                              }}
                              className="flex size-9 items-center justify-center rounded-md bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-50"
                            >
                              <XIcon className="size-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onTrack(requestToTrackable(request))}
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

      <RejectLeaveModal request={rejecting} onClose={() => setRejecting(null)} />
      <RejectReasonModal
        open={rejectingCancellation !== null}
        subtitle={
          rejectingCancellation?.employee
            ? t('leave.rejectCancellationSubtitle', {
                type: leaveTypeCode(rejectingCancellation.type, display),
                date: formatDayLabel(locale, dayFromKey(rejectingCancellation.startDate)),
              })
            : undefined
        }
        pending={decideCancellation.isPending}
        onSubmit={rejectCancellation}
        onClose={() => setRejectingCancellation(null)}
      />
    </div>
  );
}
