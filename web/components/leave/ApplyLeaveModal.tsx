'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon, SendIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useCreateLeave, useLeaveApprovers, useLeaveBalance } from '@/hooks/use-leaves';
import { describeRoute } from '@/lib/approvals';
import { leaveTypeLabel } from '@/lib/constants';
import { formatNumber } from '@/lib/i18n/format';
import { addDaysToKey, cairoDateKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { Translator } from '@/lib/i18n/translate';

const LEAVE_TYPES = ['SICK', 'CASUAL', 'ANNUAL'] as const;

function createLeaveSchema(minDate: string, t: Translator) {
  return z
    .object({
      type: z.enum(LEAVE_TYPES),
      startDate: z
        .string()
        .min(1, t('applyLeave.error.start'))
        .refine((value) => value >= minDate, { error: t('applyLeave.error.tomorrow') }),
      endDate: z.string().min(1, t('applyLeave.error.end')),
      reason: z.string().trim().min(1, t('applyLeave.error.reason')),
    })
    .refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, {
      error: t('applyLeave.error.order'),
      path: ['endDate'],
    });
}

type LeaveValues = z.infer<ReturnType<typeof createLeaveSchema>>;

interface ApplyLeaveModalProps {
  open: boolean;
  onClose: () => void;
}

export default function ApplyLeaveModal({ open, onClose }: ApplyLeaveModalProps) {
  const display = useDisplay();
  const { t, locale } = display;
  const [minDate] = useState(() => addDaysToKey(cairoDateKey(), 1));
  const schema = useMemo(() => createLeaveSchema(minDate, t), [minDate, t]);
  const createLeave = useCreateLeave();
  const { data: balance } = useLeaveBalance(open);
  const { data: route } = useLeaveApprovers(open);

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<LeaveValues>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'SICK', startDate: '', endDate: '', reason: '' },
  });
  const type = useWatch({ control, name: 'type' });

  const handleClose = () => {
    reset();
    onClose();
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createLeave.mutateAsync(values);
      toast.success(t('applyLeave.done'));
      handleClose();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={t('applyLeave.title')}
      subtitle={t('applyLeave.subtitle')}
      maxWidth="max-w-lg"
    >
      <form onSubmit={onSubmit} noValidate className="space-y-5 text-sm text-slate-700">
        {balance && (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            {t('applyLeave.balance', {
              remaining: formatNumber(locale, balance.remaining),
              year: String(balance.year),
              casual: formatNumber(locale, balance.casual.remaining),
              limit: formatNumber(locale, balance.casual.limit),
            })}
          </p>
        )}

        {route && (
          <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
            {describeRoute(route, display)}
          </p>
        )}

        <Field label={t('applyLeave.type')} htmlFor="type" error={errors.type?.message}>
          <select id="type" {...register('type')}>
            {LEAVE_TYPES.map((value) => (
              <option key={value} value={value}>
                {leaveTypeLabel(value, display)}
              </option>
            ))}
          </select>
        </Field>

        {type === 'CASUAL' && (
          <p className="text-xs text-slate-400">{t('applyLeave.casualNote')}</p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label={t('applyLeave.from')} htmlFor="startDate" error={errors.startDate?.message}>
            <input id="startDate" type="date" min={minDate} {...register('startDate')} />
          </Field>
          <Field label={t('applyLeave.to')} htmlFor="endDate" error={errors.endDate?.message}>
            <input id="endDate" type="date" min={minDate} {...register('endDate')} />
          </Field>
        </div>

        <Field label={t('applyLeave.reason')} htmlFor="reason" error={errors.reason?.message}>
          <textarea
            id="reason"
            rows={3}
            placeholder={t('applyLeave.reasonPlaceholder')}
            className="resize-none"
            {...register('reason')}
          />
        </Field>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={handleClose} className="btn-secondary flex-1">
            {t('applyLeave.cancel')}
          </button>
          <button
            type="submit"
            disabled={createLeave.isPending}
            className="btn-primary flex flex-1 items-center justify-center gap-2 disabled:opacity-50"
          >
            {createLeave.isPending ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <SendIcon className="size-4 rtl:rotate-180" />
            )}
            {createLeave.isPending ? t('applyLeave.submitting') : t('applyLeave.submit')}
          </button>
        </div>
      </form>
    </Modal>
  );
}