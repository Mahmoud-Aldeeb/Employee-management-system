'use client';

import { CheckIcon, Loader2Icon, PaperclipIcon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import RejectReasonModal from '@/components/leave/RejectReasonModal';
import { useDecideCorrection } from '@/hooks/use-corrections';
import { LEAVE_STATUS_BADGE, statusDetail } from '@/lib/approvals';
import { correctionTypeLabel, describeProposal } from '@/lib/corrections';
import { dayFromKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { formatDayLabel } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { CorrectionApproval, LeaveStatus } from '@/types';
import type { TrackedCorrection } from './CorrectionTrackingModal';

const STATUS_KEY: Record<LeaveStatus, MessageKey> = {
  APPROVED: 'status.badge.APPROVED',
  REJECTED: 'status.badge.REJECTED',
  PENDING: 'status.badge.PENDING',
  CANCELLED: 'status.badge.CANCELLED',
};

interface CorrectionApprovalsListProps {
  requests: CorrectionApproval[];
  onTrack: (tracked: TrackedCorrection) => void;
}

export default function CorrectionApprovalsList({ requests, onTrack }: CorrectionApprovalsListProps) {
  const display = useDisplay();
  const { t, locale } = display;
  const decide = useDecideCorrection();
  const [rejecting, setRejecting] = useState<CorrectionApproval | null>(null);
  const processingId = decide.isPending ? decide.variables?.id : undefined;

  const approve = async (request: CorrectionApproval) => {
    try {
      await decide.mutateAsync({ id: request.id, status: 'APPROVED' });
      toast.success(t('approvals.approved'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const reject = async (note: string) => {
    if (!rejecting) return false;

    try {
      await decide.mutateAsync({ id: rejecting.id, status: 'REJECTED', note });
      toast.success(t('approvals.rejected'));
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
              <th>{t('approvals.employee')}</th>
              <th>{t('corrections.day')}</th>
              <th className="hidden md:table-cell">{t('corrections.whatHappened')}</th>
              <th className="hidden md:table-cell">{t('corrections.requested')}</th>
              <th>{t('corrections.status')}</th>
              <th className="text-end">{t('approvals.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  {t('approvals.empty')}
                </td>
              </tr>
            ) : (
              requests.map((request) => {
                const name = request.employee?.name ?? t('approvals.unknownEmployee');
                const detail = statusDetail(request, display);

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
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 md:hidden">{request.reason}</p>
                    </td>
                    <td className="whitespace-nowrap text-xs text-slate-500">
                      {formatDayLabel(locale, dayFromKey(request.date))}
                    </td>
                    <td className="hidden text-slate-600 md:table-cell">
                      {correctionTypeLabel(request.type, display)}
                      <p className="max-w-xs truncate text-xs text-slate-400" title={request.reason}>
                        {request.reason}
                      </p>
                    </td>
                    <td className="hidden whitespace-nowrap text-xs text-slate-500 md:table-cell">
                      {describeProposal(request, display)}
                    </td>
                    <td>
                      <span className={`badge ${LEAVE_STATUS_BADGE[request.status]}`}>
                        {t(STATUS_KEY[request.status])}
                      </span>
                      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
                      {request.evidence && (
                        <a
                          href={`/api${request.evidence.downloadUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                        >
                          <PaperclipIcon className="size-3" />
                          {t('corrections.attachedFile', { name: request.evidence.name })}
                        </a>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        {request.waitingForMe && (
                          <>
                            <button
                              type="button"
                              aria-label={t('approvals.approveFor', { name })}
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
                              aria-label={t('approvals.rejectFor', { name })}
                              disabled={processingId !== undefined}
                              onClick={() => setRejecting(request)}
                              className="flex size-9 items-center justify-center rounded-md bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-50"
                            >
                              <XIcon className="size-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onTrack({ correction: request, employeeName: name })}
                          className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                        >
                          {t('corrections.track')}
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

      <RejectReasonModal
        open={rejecting !== null}
        subtitle={
          rejecting
            ? `${rejecting.employee?.name ?? t('approvals.employee')} · ${correctionTypeLabel(rejecting.type, display)} · ${formatDayLabel(locale, dayFromKey(rejecting.date))}`
            : undefined
        }
        pending={decide.isPending}
        onSubmit={reject}
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
