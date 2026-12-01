'use client';

import { PlusIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useSession } from '@/hooks/use-auth';
import { useApprovals, useLeaveBalance, useLeaves } from '@/hooks/use-leaves';
import type { TrackableLeave } from '@/lib/approvals';
import { getErrorMessage } from '@/lib/errors';
import ApplyLeaveModal from './ApplyLeaveModal';
import ApprovalsList from './ApprovalsList';
import LeaveBalanceCard from './LeaveBalanceCard';
import LeaveHistory from './LeaveHistory';
import LeaveTrackingModal from './LeaveTrackingModal';

type LeaveTab = 'mine' | 'approvals';

const TAB_BASE = 'rounded-md px-4 py-2 text-sm font-medium transition-colors';

export default function LeaveView() {
  const [modalOpen, setModalOpen] = useState(false);
  const [chosenTab, setChosenTab] = useState<LeaveTab | null>(null);
  const [tracking, setTracking] = useState<TrackableLeave | null>(null);
  const { data: session } = useSession();
  const { data, isPending, isError, error } = useLeaves();
  const isAdmin = session?.role === 'ADMIN';
  const isEmployee = session?.role === 'EMPLOYEE';
  const { data: balance } = useLeaveBalance(isEmployee);
  const { data: approvals } = useApprovals(isEmployee);

  useEffect(() => {
    if (isError) toast.error(getErrorMessage(error, 'Failed to load leaves'));
  }, [isError, error]);

  if (isPending) return <Loading fullScreen={false} />;

  if (!data) {
    return <p className="py-12 text-center text-slate-500">Failed to load leaves</p>;
  }

  const isDeleted = data.employee?.isDeleted ?? false;
  const requests = approvals?.data ?? [];
  const waiting = requests.filter((request) => request.waitingForMe).length;
  const tab: LeaveTab =
    requests.length === 0 ? 'mine' : (chosenTab ?? (waiting > 0 ? 'approvals' : 'mine'));

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Leave Management</h1>
          <p className="page-subtitle">
            {isAdmin
              ? 'Every leave request and where it stands. Managers make the decisions.'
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

      {tab === 'approvals' ? (
        <ApprovalsList
          requests={requests}
          onTrack={setTracking}
          onAct={() => setChosenTab('approvals')}
        />
      ) : (
        <LeaveHistory leaves={data.data} isAdmin={isAdmin} onTrack={setTracking} />
      )}

      <ApplyLeaveModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <LeaveTrackingModal leave={tracking} onClose={() => setTracking(null)} />
    </div>
  );
}
