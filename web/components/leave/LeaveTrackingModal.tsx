'use client';

import { useDisplay } from '@/components/i18n/LocaleProvider';
import Modal from '@/components/ui/Modal';
import { LEAVE_STATUS_BADGE, type TrackableLeave } from '@/lib/approvals';
import { leaveTypeLabel } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import { formatNumber } from '@/lib/i18n/format';
import ApprovalTimeline from './ApprovalTimeline';

interface LeaveTrackingModalProps {
  leave: TrackableLeave | null;
  onClose: () => void;
}

export default function LeaveTrackingModal({ leave, onClose }: LeaveTrackingModalProps) {
  const display = useDisplay();
  const { t, locale } = display;

  return (
    <Modal
      open={leave !== null}
      onClose={onClose}
      title={t('leaveTracking.title')}
      subtitle={
        leave
          ? `${leaveTypeLabel(leave.type, display)} · ${formatDayRange(leave.startDate, leave.endDate, display)}`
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
                  {leave.days === 1
                    ? t('days.workingOne', { count: formatNumber(locale, 1) })
                    : t('days.workingOther', { count: formatNumber(locale, leave.days) })}
                </span>
              )}
            </p>
          </div>

          {leave.approvals.length === 0 ? (
            <p className="text-slate-500">{t('leaveTracking.noSteps')}</p>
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
