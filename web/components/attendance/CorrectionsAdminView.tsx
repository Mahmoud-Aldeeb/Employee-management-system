'use client';

import { format } from 'date-fns';
import { SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import { useAllCorrections } from '@/hooks/use-corrections';
import { useDebounce } from '@/hooks/use-debounce';
import { LEAVE_STATUS_BADGE, statusDetail } from '@/lib/approvals';
import { CORRECTION_TYPE_LABELS, describeProposal } from '@/lib/corrections';
import { dayFromKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { LeaveStatus } from '@/types';
import CorrectionTrackingModal, { type TrackedCorrection } from './CorrectionTrackingModal';

export default function CorrectionsAdminView() {
  const [status, setStatus] = useState<LeaveStatus | ''>('');
  const [search, setSearch] = useState('');
  const [tracking, setTracking] = useState<TrackedCorrection | null>(null);
  const debouncedSearch = useDebounce(search, 400);
  const list = useAllCorrections({ status, search: debouncedSearch });
  const failed = list.isError && !list.data;

  useEffect(() => {
    if (failed) toast.error(getErrorMessage(list.error, 'Failed to load corrections'));
  }, [failed, list.error]);

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Attendance Corrections</h1>
          <p className="page-subtitle">
            Every correction request and where it stands. Managers make the decisions.
          </p>
        </div>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search corrections"
            placeholder="Search by employee name..."
            className="pl-10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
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

      {list.isPending ? (
        <Loading fullScreen={false} />
      ) : failed ? (
        <p className="py-12 text-center text-slate-500">Failed to load corrections</p>
      ) : (
        <div
          aria-busy={list.isPlaceholderData}
          className={`card overflow-hidden transition-opacity ${list.isPlaceholderData ? 'opacity-60' : ''}`}
        >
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
                {list.items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      No correction requests found
                    </td>
                  </tr>
                ) : (
                  list.items.map((correction) => {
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

      <InfiniteScrollFooter
        itemCount={list.items.length}
        pageCount={list.data?.pages.length ?? 0}
        hasNextPage={list.hasNextPage}
        isFetchingNextPage={list.isFetchingNextPage}
        isError={list.isFetchNextPageError}
        onLoadMore={() => {
          void list.fetchNextPage();
        }}
      />

      <CorrectionTrackingModal tracked={tracking} onClose={() => setTracking(null)} />
    </div>
  );
}
