'use client';

import { useDisplay } from '@/components/i18n/LocaleProvider';
import { LEAVE_STATUS_BADGE, statusDetail } from '@/lib/approvals';
import { correctionTypeLabel, describeProposal } from '@/lib/corrections';
import { dayFromKey } from '@/lib/dates';
import { formatDayLabel } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { AttendanceCorrection, LeaveStatus } from '@/types';
import type { TrackedCorrection } from './CorrectionTrackingModal';

const STATUS_KEY: Record<LeaveStatus, MessageKey> = {
  APPROVED: 'status.badge.APPROVED',
  REJECTED: 'status.badge.REJECTED',
  PENDING: 'status.badge.PENDING',
  CANCELLED: 'status.badge.CANCELLED',
};

interface CorrectionsListProps {
  corrections: AttendanceCorrection[];
  onTrack: (tracked: TrackedCorrection) => void;
}

export default function CorrectionsList({ corrections, onTrack }: CorrectionsListProps) {
  const display = useDisplay();
  const { t, locale } = display;

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              <th>{t('corrections.day')}</th>
              <th>{t('corrections.whatHappened')}</th>
              <th className="hidden md:table-cell">{t('corrections.requested')}</th>
              <th className="hidden md:table-cell">{t('corrections.reason')}</th>
              <th>{t('corrections.status')}</th>
              <th>
                <span className="sr-only">{t('corrections.track')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {corrections.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  {t('corrections.empty')}
                </td>
              </tr>
            ) : (
              corrections.map((correction) => {
                const detail = statusDetail(correction, display);

                return (
                  <tr key={correction.id}>
                    <td className="whitespace-nowrap font-medium text-slate-900">
                      {formatDayLabel(locale, dayFromKey(correction.date))}
                    </td>
                    <td className="text-slate-600">{correctionTypeLabel(correction.type, display)}</td>
                    <td className="hidden whitespace-nowrap text-xs text-slate-500 md:table-cell">
                      {describeProposal(correction, display)}
                    </td>
                    <td
                      className="hidden max-w-xs truncate text-slate-500 md:table-cell"
                      title={correction.reason}
                    >
                      {correction.reason}
                    </td>
                    <td>
                      <span className={`badge ${LEAVE_STATUS_BADGE[correction.status]}`}>
                        {t(STATUS_KEY[correction.status])}
                      </span>
                      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
                    </td>
                    <td className="text-end">
                      <button
                        type="button"
                        onClick={() => onTrack({ correction })}
                        className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                      >
                        {t('corrections.track')}
                      </button>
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
