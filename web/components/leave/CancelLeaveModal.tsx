'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useRequestCancellation, useWithdrawLeave } from '@/hooks/use-leaves';
import { LEAVE_TYPE_LABELS } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { LeaveType } from '@/types';

const schema = z.object({
  reason: z.string().trim().max(300, 'Use 300 characters or fewer'),
});

type CancelValues = z.infer<typeof schema>;

export type CancelMode = 'withdraw' | 'cancellation';

export interface CancelTarget {
  id: string;
  mode: CancelMode;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days?: number;
}

interface CancelLeaveModalProps {
  target: CancelTarget | null;
  onClose: () => void;
}

const COPY: Record<
  CancelMode,
  { title: string; subtitle: string; action: string; done: string; hint: string }
> = {
  withdraw: {
    title: 'Withdraw this request',
    subtitle: 'It has not been decided yet, so it goes back to you right away.',
    action: 'Withdraw request',
    done: 'Request withdrawn',
    hint: 'Your managers are told the request is no longer waiting for them.',
  },
  cancellation: {
    title: 'Ask to cancel this leave',
    subtitle: 'The managers who approved the leave decide whether to cancel it.',
    action: 'Ask for cancellation',
    done: 'Cancellation asked for',
    hint: 'The days go back to your balance once a manager approves the cancellation.',
  },
};

export default function CancelLeaveModal({ target, onClose }: CancelLeaveModalProps) {
  const withdraw = useWithdrawLeave();
  const requestCancellation = useRequestCancellation();
  const pending = withdraw.isPending || requestCancellation.isPending;
  const copy = COPY[target?.mode ?? 'withdraw'];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CancelValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: '' },
  });

  const close = () => {
    reset();
    onClose();
  };

  const submit = handleSubmit(async ({ reason }) => {
    if (!target) return;

    try {
      const input = reason ? { id: target.id, reason } : { id: target.id };
      if (target.mode === 'withdraw') {
        await withdraw.mutateAsync(input);
      } else {
        await requestCancellation.mutateAsync(input);
      }
      toast.success(copy.done);
      close();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <Modal
      open={target !== null}
      onClose={close}
      title={copy.title}
      subtitle={
        target
          ? `${LEAVE_TYPE_LABELS[target.type]} · ${formatDayRange(target.startDate, target.endDate)}${
              target.days !== undefined
                ? ` · ${target.days} ${target.days === 1 ? 'day' : 'days'}`
                : ''
            }`
          : undefined
      }
      maxWidth="max-w-lg"
    >
      <form onSubmit={submit} noValidate className="space-y-5 text-sm text-slate-700">
        <p className="text-slate-500">{copy.subtitle}</p>

        <Field label="Reason (optional)" htmlFor="cancelReason" error={errors.reason?.message}>
          <textarea
            id="cancelReason"
            rows={3}
            placeholder="Plans changed, travel cancelled..."
            className="resize-none"
            {...register('reason')}
          />
        </Field>

        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">{copy.hint}</p>

        <div className="flex gap-3 pt-1">
          <button type="button" onClick={close} className="btn-secondary flex-1">
            Keep the leave
          </button>
          <button
            type="submit"
            disabled={pending}
            className="flex flex-1 items-center justify-center gap-2 rounded-md bg-indigo-600 px-5 py-2.5 text-sm text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {pending && <Loader2Icon className="size-4 animate-spin" />}
            {copy.action}
          </button>
        </div>
      </form>
    </Modal>
  );
}
