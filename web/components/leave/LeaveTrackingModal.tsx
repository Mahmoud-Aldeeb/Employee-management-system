'use client';

import Modal from '@/components/ui/Modal';
import { LEAVE_STATUS_BADGE, type TrackableLeave } from '@/lib/approvals';
import { LEAVE_TYPE_LABELS } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import ApprovalTimeline from './ApprovalTimeline';

interface LeaveTrackingModalProps {
  leave: TrackableLeave | null;
  onClose: () => void;
}

export default function LeaveTrackingModal({ leave, onClose }: LeaveTrackingModalProps) {
  return (
    <Modal
      open={leave !== null}
      onClose={onClose}
      title="Track request"
      subtitle={
        leave
          ? `${LEAVE_TYPE_LABELS[leave.type]} · ${formatDayRange(leave.startDate, leave.endDate)}`
          : undefined
      }
      maxWidth="max-w-lg"
    >
      {leave && (
        <div className="space-y-5 text-sm text-slate-700">
          <div className="rounded-lg bg-slate-50 px-3 py-2.5">
            {leave.employeeName && (
              <p className="font-medium text-slate-900">{leave.employeeName}</p>
            )}
            <p className="text-slate-600">{leave.reason}</p>
            <p className="mt-2 flex items-center gap-2">
              <span className={`badge ${LEAVE_STATUS_BADGE[leave.status]}`}>{leave.status}</span>
              {leave.days !== undefined && (
                <span className="text-xs text-slate-500">
                  {leave.days} {leave.days === 1 ? 'working day' : 'working days'}
                </span>
              )}
            </p>
          </div>

          {leave.approvals.length === 0 ? (
            <p className="text-slate-500">
              This request was made before approvals were tracked, so there are no steps to show.
            </p>
          ) : (
            <ApprovalTimeline
              steps={leave.approvals}
              status={leave.status}
              submittedAt={leave.createdAt}
            />
          )}
        </div>
      )}
    </Modal>
  );
}
