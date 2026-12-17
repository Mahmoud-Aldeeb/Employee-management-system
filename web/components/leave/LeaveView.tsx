'use client';

import { PlusIcon, SearchIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import { useSession } from '@/hooks/use-auth';
import { useDebounce } from '@/hooks/use-debounce';
import {
  useApprovals,
  useDecideCancellation,
  useDecideLeave,
  useLeaveBalance,
  useLeaveList,
} from '@/hooks/use-leaves';
import type { TrackableLeave } from '@/lib/approvals';
import { getErrorMessage } from '@/lib/errors';
import type { LeaveApplication } from '@/types';
import ApplyLeaveModal from './ApplyLeaveModal';
import ApprovalsList from './ApprovalsList';
import CancelLeaveModal, { type CancelTarget } from './CancelLeaveModal';
import LeaveBalanceCard from './LeaveBalanceCard';
import LeaveHistory from './LeaveHistory';
import LeaveTrackingModal from './LeaveTrackingModal';
import RejectReasonModal from './RejectReasonModal';

type LeaveTab = 'mine' | 'approvals';

const TAB_BASE = 'rounded-md px-4 py-2 text-sm font-medium transition-colors';

export default function LeaveView() {
  const [modalOpen, setModalOpen] = useState(false);
  const [chosenTab, setChosenTab] = useState<LeaveTab | null>(null);
  const [tracking, setTracking] = useState<TrackableLeave | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget | null>(null);
  const [rejectingCancellation, setRejectingCancellation] =
    useState<LeaveApplication | null>(null);
  const [search, setSearch] = useState('');
  const [waitingDays, setWaitingDays] = useState(0);
  const [rejectingLeave, setRejectingLeave] = useState<LeaveApplication | null>(
    null,
  );
  const debouncedSearch = useDebounce(search, 400);
  const { data: session } = useSession();
  const isAdmin = session?.role === 'ADMIN';
  const isEmployee = session?.role === 'EMPLOYEE';
  const leaves = useLeaveList(
    isAdmin ? debouncedSearch : '',
    isAdmin ? waitingDays : 0,
  );
  const { data: balance } = useLeaveBalance(isEmployee);
  const approvals = useApprovals(isEmployee);
  const decideCancellation = useDecideCancellation();
  const decideLeave = useDecideLeave();

  useEffect(() => {
    if (leaves.isError && !leaves.data) {
      toast.error(getErrorMessage(leaves.error, 'Failed to load leaves'));
    }
  }, [leaves.isError, leaves.data, leaves.error]);

  if (leaves.isPending) return <Loading fullScreen={false} />;

  if (!leaves.data) {
    return <p className="py-12 text-center text-slate-500">Failed to load leaves</p>;
  }

  const isDeleted = leaves.firstPage?.employee?.isDeleted ?? false;

  const approveCancellation = async (leave: LeaveApplication) => {
    try {
      await decideCancellation.mutateAsync({
        id: leave._id,
        status: 'APPROVED',
      });
      toast.success('Cancellation approved');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const approveLeave = async (leave: LeaveApplication) => {
    try {
      await decideLeave.mutateAsync({ id: leave._id, status: 'APPROVED' });
      toast.success('Leave approved');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const rejectLeave = async (note: string) => {
    if (!rejectingLeave) return false;

    try {
      await decideLeave.mutateAsync({
        id: rejectingLeave._id,
        status: 'REJECTED',
        note,
      });
      toast.success('Leave rejected');
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  };

  const rejectCancellation = async (note: string) => {
    if (!rejectingCancellation) return false;

    try {
      await decideCancellation.mutateAsync({
        id: rejectingCancellation._id,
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
  const requests = approvals.items;
  const waiting =
    approvals.firstPage?.waiting ?? requests.filter((request) => request.waitingForMe).length;
  const tab: LeaveTab =
    requests.length === 0 ? 'mine' : (chosenTab ?? (waiting > 0 ? 'approvals' : 'mine'));
  const active = tab === 'approvals' ? approvals : leaves;

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Leave Management</h1>
          <p className="page-subtitle">
            {isAdmin
              ? 'Every leave request and where it stands. Managers decide; you can step in when one is away.'
              : 'Your leave history and requests'}
          </p>
        </div>
        {!isAdmin && !isDeleted && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="btn-primary flex w-full items-center justify-center gap-2 sm:w-auto"
          >
            <PlusIcon className="size-4" /> Apply for Leave
          </button>
        )}
      </div>

      {balance && <LeaveBalanceCard balance={balance} className="mb-6 max-w-xl sm:mb-8" />}

      {requests.length > 0 && (
        <div role="tablist" aria-label="Leave requests" className="mb-4 flex gap-1 rounded-lg bg-slate-100 p-1 sm:w-fit">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mine'}
            onClick={() => setChosenTab('mine')}
            className={`${TAB_BASE} ${tab === 'mine' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            My requests
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'approvals'}
            onClick={() => setChosenTab('approvals')}
            className={`${TAB_BASE} flex items-center gap-2 ${tab === 'approvals' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            Needs my approval
            {waiting > 0 && (
              <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] leading-none text-white">
                {waiting}
              </span>
            )}
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1 sm:max-w-md">
            <SearchIcon className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search leave requests"
              placeholder="Search by employee name..."
              className="pl-10"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <select
            aria-label="Filter by how long a request has waited"
            value={waitingDays}
            onChange={(event) => setWaitingDays(Number(event.target.value))}
            className="sm:w-56"
          >
            <option value={0}>Any waiting time</option>
            <option value={2}>Waiting more than 2 days</option>
            <option value={3}>Waiting more than 3 days</option>
            <option value={7}>Waiting more than a week</option>
            <option value={14}>Waiting more than 2 weeks</option>
          </select>
        </div>
      )}

      {tab === 'approvals' ? (
        <ApprovalsList
          requests={requests}
          onTrack={setTracking}
          onAct={() => setChosenTab('approvals')}
        />
      ) : (
        <div
          aria-busy={leaves.isPlaceholderData}
          className={leaves.isPlaceholderData ? 'opacity-60' : ''}
        >
          <LeaveHistory
            leaves={leaves.items}
            isAdmin={isAdmin}
            onTrack={setTracking}
            onCancel={setCancelTarget}
            onDecide={(leave, status) =>
              status === 'APPROVED'
                ? void approveLeave(leave)
                : setRejectingLeave(leave)
            }
            onDecideCancellation={(leave, status) =>
              status === 'APPROVED'
                ? void approveCancellation(leave)
                : setRejectingCancellation(leave)
            }
          />
        </div>
      )}
      <InfiniteScrollFooter
        itemCount={active.items.length}
        pageCount={active.data?.pages.length ?? 0}
        hasNextPage={active.hasNextPage}
        isFetchingNextPage={active.isFetchingNextPage}
        isError={active.isFetchNextPageError}
        onLoadMore={() => {
          void active.fetchNextPage();
        }}
      />

      <ApplyLeaveModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <LeaveTrackingModal leave={tracking} onClose={() => setTracking(null)} />
      <CancelLeaveModal target={cancelTarget} onClose={() => setCancelTarget(null)} />
      <RejectReasonModal
        open={rejectingLeave !== null}
        subtitle={
          rejectingLeave
            ? `${rejectingLeave.type} leave of ${
                rejectingLeave.employee
                  ? `${rejectingLeave.employee.firstName} ${rejectingLeave.employee.lastName}`
                  : 'this employee'
              }`
            : undefined
        }
        pending={decideLeave.isPending}
        onSubmit={rejectLeave}
        onClose={() => setRejectingLeave(null)}
      />
      <RejectReasonModal
        open={rejectingCancellation !== null}
        subtitle={
          rejectingCancellation
            ? `Cancelling ${rejectingCancellation.type} leave of ${rejectingCancellation.startDate.slice(0, 10)}`
            : undefined
        }
        pending={decideCancellation.isPending}
        onSubmit={rejectCancellation}
        onClose={() => setRejectingCancellation(null)}
      />
    </div>
  );
}
