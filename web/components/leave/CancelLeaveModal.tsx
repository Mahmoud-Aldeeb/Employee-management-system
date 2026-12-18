'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useRequestCancellation, useWithdrawLeave } from '@/hooks/use-leaves';
import { leaveTypeLabel } from '@/lib/constants';
import { formatDayRange } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { formatNumber } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { Translator } from '@/lib/i18n/translate';
import type { LeaveType } from '@/types';

function buildSchema(t: Translator) {
  return z.object({
    reason: z.string().trim().max(300, t('cancelLeave.error.tooLong')),
  });
}

type CancelValues = z.infer<ReturnType<typeof buildSchema>>;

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

const COPY_KEYS: Record<
  CancelMode,
  { title: MessageKey; subtitle: MessageKey; action: MessageKey; done: MessageKey; hint: MessageKey }
> = {
  withdraw: {
    title: 'cancelLeave.withdraw.title',
    subtitle: 'cancelLeave.withdraw.subtitle',
    action: 'cancelLeave.withdraw.action',
    done: 'cancelLeave.withdraw.done',
    hint: 'cancelLeave.withdraw.hint',
  },
  cancellation: {
    title: 'cancelLeave.request.title',
    subtitle: 'cancelLeave.request.subtitle',
    action: 'cancelLeave.request.action',
    done: 'cancelLeave.request.done',
    hint: 'cancelLeave.request.hint',
  },
};

export default function CancelLeaveModal({ target, onClose }: CancelLeaveModalProps) {
  const display = useDisplay();
  const { t, locale } = display;
  const withdraw = useWithdrawLeave();
  const requestCancellation = useRequestCancellation();
  const pending = withdraw.isPending || requestCancellation.isPending;
  const keys = COPY_KEYS[target?.mode ?? 'withdraw'];
  const copy = {
    title: t(keys.title),
    subtitle: t(keys.subtitle),
    action: t(keys.action),
    done: t(keys.done),
    hint: t(keys.hint),
  };
  const schema = useMemo(() => buildSchema(t), [t]);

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
          ? `${leaveTypeLabel(target.type, display)} · ${formatDayRange(target.startDate, target.endDate, display)}${
              target.days !== undefined
                ? ` · ${
                    target.days === 1
                      ? t('days.one', { count: formatNumber(locale, 1) })
                      : t('days.other', { count: formatNumber(locale, target.days) })
                  }`
                : ''
            }`
          : undefined
      }
      maxWidth="max-w-lg"
    >
      <form onSubmit={submit} noValidate className="space-y-5 text-sm text-slate-700">
        <p className="text-slate-500">{copy.subtitle}</p>

        <Field label={t('cancelLeave.reason')} htmlFor="cancelReason" error={errors.reason?.message}>
          <textarea
            id="cancelReason"
            rows={3}
            placeholder={t('cancelLeave.reasonPlaceholder')}
            className="resize-none"
            {...register('reason')}
          />
        </Field>

        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">{copy.hint}</p>

        <div className="flex gap-3 pt-1">
          <button type="button" onClick={close} className="btn-secondary flex-1">
            {t('cancelLeave.keep')}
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
