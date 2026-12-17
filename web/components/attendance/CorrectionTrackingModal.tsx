'use client';

import { useDisplay } from '@/components/i18n/LocaleProvider';
import ApprovalTimeline from '@/components/leave/ApprovalTimeline';
import Modal from '@/components/ui/Modal';
import { LEAVE_STATUS_BADGE } from '@/lib/approvals';
import {
  correctionTypeLabel,
  describeProposal,
  describeSnapshot,
} from '@/lib/corrections';
import { dayFromKey } from '@/lib/dates';
import { formatDayLabel } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { AttendanceCorrection, LeaveStatus } from '@/types';

const STATUS_KEY: Record<LeaveStatus, MessageKey> = {
  APPROVED: 'status.badge.APPROVED',
  REJECTED: 'status.badge.REJECTED',
  PENDING: 'status.badge.PENDING',
  CANCELLED: 'status.badge.CANCELLED',
};

export interface TrackedCorrection {
  correction: AttendanceCorrection;
  employeeName?: string;
}

interface CorrectionTrackingModalProps {
  tracked: TrackedCorrection | null;
  onClose: () => void;
}

function Change({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 text-xs">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-end font-medium text-slate-800">{value}</dd>
    </div>
  );
}

export default function CorrectionTrackingModal({ tracked, onClose }: CorrectionTrackingModalProps) {
  const display = useDisplay();
  const { t, locale } = display;
  const correction = tracked?.correction;

  return (
    <Modal
      open={tracked !== null}
      onClose={onClose}
      title={t('tracking.title')}
      subtitle={
        correction
          ? `${correctionTypeLabel(correction.type, display)} · ${formatDayLabel(locale, dayFromKey(correction.date))}`
          : undefined
      }
      maxWidth="max-w-lg"
    >
      {tracked && correction && (
        <div className="space-y-5 text-sm text-slate-700">
          <div className="rounded-lg bg-slate-50 px-3 py-2.5">
            {tracked.employeeName && (
              <p className="font-medium text-slate-900">{tracked.employeeName}</p>
            )}
            <p className="text-slate-600">{correction.reason}</p>
            <p className="mt-1 text-xs text-slate-500">
              {t('tracking.requested', { value: describeProposal(correction, display) })}
            </p>
            {correction.evidenceUrl && /^https?:\/\//i.test(correction.evidenceUrl) && (
              <a
                href={correction.evidenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                {t('tracking.openLink')}
              </a>
            )}
            <p className="mt-2">
              <span className={`badge ${LEAVE_STATUS_BADGE[correction.status]}`}>
                {t(STATUS_KEY[correction.status])}
              </span>
            </p>
          </div>

          <ApprovalTimeline
            steps={correction.approvals}
            status={correction.status}
            submittedAt={correction.createdAt}
          />

          {correction.applied && (
            <dl className="space-y-2 rounded-lg border border-slate-200 px-3 py-2.5">
              <Change
                label={t('tracking.before')}
                value={describeSnapshot(correction.previous, display)}
              />
              <Change
                label={t('tracking.after')}
                value={describeSnapshot(correction.applied, display)}
              />
            </dl>
          )}
        </div>
      )}
    </Modal>
  );
}
