'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useDecideLeave } from '@/hooks/use-leaves';
import { LEAVE_TYPE_LABELS } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { ApprovalRequest } from '@/types';

const schema = z.object({
  note: z
    .string()
    .trim()
    .min(1, 'Please give a reason')
    .max(300, 'Use 300 characters or fewer'),
});

type RejectValues = z.infer<typeof schema>;

interface RejectLeaveModalProps {
  request: ApprovalRequest | null;
  onClose: () => void;
}

export default function RejectLeaveModal({ request, onClose }: RejectLeaveModalProps) {
  const decide = useDecideLeave();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RejectValues>({
    resolver: zodResolver(schema),
    defaultValues: { note: '' },
  });

  const handleClose = () => {
    reset();
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    if (!request) return;

    try {
      await decide.mutateAsync({ id: request.id, status: 'REJECTED', note: values.note });
      toast.success('Request rejected');
      handleClose();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <Modal
      open={request !== null}
      onClose={handleClose}
      title="Reject request"
      subtitle={
        request
          ? `${request.employee?.name ?? 'Employee'} · ${LEAVE_TYPE_LABELS[request.type]} · ${formatDayRange(request.startDate, request.endDate)}`
          : undefined
      }
      maxWidth="max-w-lg"
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5 text-sm text-slate-700">
        <Field label="Reason" htmlFor="rejectNote" error={errors.note?.message}>
          <textarea
            id="rejectNote"
            rows={3}
            placeholder="Tell the employee why the request cannot go ahead..."
            className="resize-none"
            {...register('note')}
          />
        </Field>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={handleClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button
            type="submit"
            disabled={decide.isPending}
            className="flex flex-1 items-center justify-center gap-2 rounded-md bg-rose-600 px-5 py-2.5 text-sm text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
          >
            {decide.isPending && <Loader2Icon className="size-4 animate-spin" />}
            Reject request
          </button>
        </div>
      </form>
    </Modal>
  );
}
