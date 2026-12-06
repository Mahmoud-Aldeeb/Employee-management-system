'use client';

import { toast } from 'react-hot-toast';
import { useDecideLeave } from '@/hooks/use-leaves';
import { LEAVE_TYPE_LABELS } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { ApprovalRequest } from '@/types';
import RejectReasonModal from './RejectReasonModal';

interface RejectLeaveModalProps {
  request: ApprovalRequest | null;
  onClose: () => void;
}

export default function RejectLeaveModal({ request, onClose }: RejectLeaveModalProps) {
  const decide = useDecideLeave();

  const submit = async (note: string) => {
    if (!request) return false;

    try {
      await decide.mutateAsync({ id: request.id, status: 'REJECTED', note });
      toast.success('Request rejected');
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  };

  return (
    <RejectReasonModal
      open={request !== null}
      subtitle={
        request
          ? `${request.employee?.name ?? 'Employee'} · ${LEAVE_TYPE_LABELS[request.type]} · ${formatDayRange(request.startDate, request.endDate)}`
          : undefined
      }
      pending={decide.isPending}
      onSubmit={submit}
      onClose={onClose}
    />
  );
}
