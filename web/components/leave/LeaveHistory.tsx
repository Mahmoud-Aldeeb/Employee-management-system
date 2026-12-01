'use client';

import { LEAVE_STATUS_BADGE, statusDetail, toTrackable, type TrackableLeave } from '@/lib/approvals';
import { formatDayRange } from '@/lib/dates';
import type { LeaveApplication } from '@/types';

interface LeaveHistoryProps {
  leaves: LeaveApplication[];
  isAdmin: boolean;
  onTrack: (leave: TrackableLeave) => void;
}

export default function LeaveHistory({ leaves, isAdmin, onTrack }: LeaveHistoryProps) {
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              {isAdmin && <th>Employee</th>}
              <th>Type</th>
              <th>Dates</th>
              <th className="hidden md:table-cell">Reason</th>
              <th>Status</th>
              <th>
                <span className="sr-only">Track</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {leaves.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-slate-400">
                  No records found
                </td>
              </tr>
            ) : (
              leaves.map((leave) => {
                const detail = statusDetail(leave);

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
                      <span className="badge bg-slate-100 text-slate-600">{leave.type}</span>
                    </td>
                    <td className="text-xs text-slate-500">
                      <span className="whitespace-nowrap">
                        {formatDayRange(leave.startDate, leave.endDate)}
                        {leave.days !== undefined && (
                          <span className="ml-1 text-slate-400">
                            · {leave.days} {leave.days === 1 ? 'day' : 'days'}
                          </span>
                        )}
                      </span>
                      <p className="mt-1 line-clamp-2 md:hidden">{leave.reason}</p>
                    </td>
                    <td className="hidden max-w-xs truncate text-slate-500 md:table-cell" title={leave.reason}>
                      {leave.reason}
                    </td>
                    <td>
                      <span className={`badge ${LEAVE_STATUS_BADGE[leave.status]}`}>{leave.status}</span>
                      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => onTrack(toTrackable(leave))}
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
