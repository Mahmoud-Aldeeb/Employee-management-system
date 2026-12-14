'use client';

import { CheckIcon, Loader2Icon, XIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDecideCancellation, useDecideLeave } from '@/hooks/use-leaves';
import {
  LEAVE_STATUS_BADGE,
  cancellationDetail,
  requestToTrackable,
  statusDetail,
  type TrackableLeave,
} from '@/lib/approvals';
import { formatDayRange } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { ApprovalRequest } from '@/types';
import RejectLeaveModal from './RejectLeaveModal';
import RejectReasonModal from './RejectReasonModal';

interface ApprovalsListProps {
  requests: ApprovalRequest[];
  onTrack: (leave: TrackableLeave) => void;
  onAct: () => void;
}

export default function ApprovalsList({ requests, onTrack, onAct }: ApprovalsListProps) {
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
        toast.success('Cancellation approved');
        return;
      }
      await decide.mutateAsync({ id: request.id, status: 'APPROVED' });
      toast.success('Request approved');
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
      toast.success('Cancellation rejected');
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
              <th>Employee</th>
              <th>Type</th>
              <th>Dates</th>
              <th className="hidden md:table-cell">Reason</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {requests.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  Nothing is waiting for you
                </td>
              </tr>
            ) : (
              requests.map((request) => {
                const name = request.employee?.name ?? 'Unknown employee';
                const detail = statusDetail(request);
                const cancelling = cancellationDetail(request);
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
                      <span className="badge bg-slate-100 text-slate-600">{request.type}</span>
                    </td>
                    <td className="text-xs text-slate-500">
                      <span className="whitespace-nowrap">
                        {formatDayRange(request.startDate, request.endDate)}
                        <span className="ml-1 text-slate-400">
                          · {request.days} {request.days === 1 ? 'day' : 'days'}
                        </span>
                      </span>
                      <p className="mt-1 line-clamp-2 md:hidden">{request.reason}</p>
                    </td>
                    <td className="hidden max-w-xs truncate text-slate-500 md:table-cell" title={request.reason}>
                      {request.reason}
                    </td>
                    <td>
                      <span className={`badge ${LEAVE_STATUS_BADGE[request.status]}`}>{request.status}</span>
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
                                  ? `Approve cancellation for ${name}`
                                  : `Approve leave for ${name}`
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
                                  ? `Reject cancellation for ${name}`
                                  : `Reject leave for ${name}`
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
                          Track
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
            ? `Cancelling ${rejectingCancellation.type} leave of ${rejectingCancellation.employee.name}`
            : undefined
        }
        pending={decideCancellation.isPending}
        onSubmit={rejectCancellation}
        onClose={() => setRejectingCancellation(null)}
      />
    </div>
  );
}
