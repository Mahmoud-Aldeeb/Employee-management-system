'use client';

import { format } from 'date-fns';
import { LEAVE_STATUS_BADGE, statusDetail } from '@/lib/approvals';
import { CORRECTION_TYPE_LABELS, describeProposal } from '@/lib/corrections';
import { dayFromKey } from '@/lib/dates';
import type { AttendanceCorrection } from '@/types';
import type { TrackedCorrection } from './CorrectionTrackingModal';

interface CorrectionsListProps {
  corrections: AttendanceCorrection[];
  onTrack: (tracked: TrackedCorrection) => void;
}

export default function CorrectionsList({ corrections, onTrack }: CorrectionsListProps) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              <th>Day</th>
              <th>What happened</th>
              <th className="hidden md:table-cell">Requested</th>
              <th className="hidden md:table-cell">Reason</th>
              <th>Status</th>
              <th>
                <span className="sr-only">Track</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {corrections.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  No correction requests yet
                </td>
              </tr>
            ) : (
              corrections.map((correction) => {
                const detail = statusDetail(correction);

                return (
                  <tr key={correction.id}>
                    <td className="whitespace-nowrap font-medium text-slate-900">
                      {format(dayFromKey(correction.date), 'MMM dd, yyyy')}
                    </td>
                    <td className="text-slate-600">{CORRECTION_TYPE_LABELS[correction.type]}</td>
                    <td className="hidden whitespace-nowrap text-xs text-slate-500 md:table-cell">
                      {describeProposal(correction)}
                    </td>
                    <td
                      className="hidden max-w-xs truncate text-slate-500 md:table-cell"
                      title={correction.reason}
                    >
                      {correction.reason}
                    </td>
                    <td>
                      <span className={`badge ${LEAVE_STATUS_BADGE[correction.status]}`}>
                        {correction.status}
                      </span>
                      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => onTrack({ correction })}
                        className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                      >
                        Track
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
