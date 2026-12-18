'use client';

import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useDecideLeave } from '@/hooks/use-leaves';
import { leaveTypeLabel } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { ApprovalRequest } from '@/types';
import RejectReasonModal from './RejectReasonModal';

interface RejectLeaveModalProps {
  request: ApprovalRequest | null;
  onClose: () => void;
}

export default function RejectLeaveModal({ request, onClose }: RejectLeaveModalProps) {
  const display = useDisplay();
  const { t } = display;
  const decide = useDecideLeave();

  const submit = async (note: string) => {
    if (!request) return false;

    try {
      await decide.mutateAsync({ id: request.id, status: 'REJECTED', note });
      toast.success(t('leave.toast.requestRejected'));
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
          ? `${request.employee?.name ?? t('approvals.employee')} · ${leaveTypeLabel(request.type, display)} · ${formatDayRange(request.startDate, request.endDate, display)}`
          : undefined
      }
      pending={decide.isPending}
      onSubmit={submit}
      onClose={onClose}
    />
  );
}
