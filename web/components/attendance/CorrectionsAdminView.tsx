'use client';

import { format } from 'date-fns';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useAllCorrections } from '@/hooks/use-corrections';
import { LEAVE_STATUS_BADGE, statusDetail } from '@/lib/approvals';
import { CORRECTION_TYPE_LABELS, describeProposal } from '@/lib/corrections';
import { dayFromKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { LeaveStatus } from '@/types';
import CorrectionTrackingModal, { type TrackedCorrection } from './CorrectionTrackingModal';

export default function CorrectionsAdminView() {
  const [status, setStatus] = useState<LeaveStatus | ''>('');
  const [tracking, setTracking] = useState<TrackedCorrection | null>(null);
  const { data, isPending, isError, error } = useAllCorrections(status);

  useEffect(() => {
    if (isError) toast.error(getErrorMessage(error, 'Failed to load corrections'));
  }, [isError, error]);

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Attendance Corrections</h1>
          <p className="page-subtitle">
            Every correction request and where it stands. Managers make the decisions.
          </p>
        </div>
        <select
          aria-label="Filter by status"
          value={status}
          onChange={(event) => setStatus(event.target.value as LeaveStatus | '')}
          className="sm:w-48"
        >
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {isPending ? (
        <Loading fullScreen={false} />
      ) : !data ? (
        <p className="py-12 text-center text-slate-500">Failed to load corrections</p>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table-modern">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Day</th>
                  <th className="hidden md:table-cell">What happened</th>
                  <th className="hidden md:table-cell">Requested</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Track</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.data.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      No correction requests found
                    </td>
                  </tr>
                ) : (
                  data.data.map((correction) => {
                    const name = correction.employee?.name ?? 'Unknown employee';
                    const detail = statusDetail(correction);

                    return (
                      <tr key={correction.id}>
                        <td>
                          <p className="whitespace-nowrap text-slate-900">{name}</p>
                          {correction.employee?.department && (
                            <p className="text-xs text-slate-400">{correction.employee.department}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-xs text-slate-500">
                          {format(dayFromKey(correction.date), 'MMM dd, yyyy')}
                        </td>
                        <td className="hidden text-slate-600 md:table-cell">
                          {CORRECTION_TYPE_LABELS[correction.type]}
                        </td>
                        <td className="hidden whitespace-nowrap text-xs text-slate-500 md:table-cell">
                          {describeProposal(correction)}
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
                            onClick={() => setTracking({ correction, employeeName: name })}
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
      )}

      <CorrectionTrackingModal tracked={tracking} onClose={() => setTracking(null)} />
    </div>
  );
}
