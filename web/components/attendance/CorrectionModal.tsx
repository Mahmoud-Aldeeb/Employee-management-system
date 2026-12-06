'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon, SendIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import Field from '@/components/ui/Field';
import Modal from '@/components/ui/Modal';
import { useCreateCorrection } from '@/hooks/use-corrections';
import { useLeaveApprovers } from '@/hooks/use-leaves';
import {
  CORRECTION_TYPE_LABELS,
  CORRECTION_TYPES,
  describeCorrectionRoute,
  fieldsFor,
  isWeekendKey,
  latestWorkday,
  windowStart,
} from '@/lib/corrections';
import { cairoDateKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { CorrectionInput, CorrectionType } from '@/types';

function buildSchema(today: string) {
  const earliest = windowStart(today);
  const visible = (type: CorrectionType, date: string) => fieldsFor(type, date === today);

  return z
    .object({
      type: z.enum(CORRECTION_TYPES),
      date: z.string().min(1, 'Select the day to correct'),
      checkIn: z.string(),
      checkOut: z.string(),
      reason: z
        .string()
        .trim()
        .min(1, 'Please explain what happened')
        .max(500, 'Use 500 characters or fewer'),
      evidenceUrl: z
        .string()
        .trim()
        .refine((value) => value === '' || /^https?:\/\/\S+$/i.test(value), {
          error: 'Enter a link that starts with http:// or https://',
        }),
    })
    .refine((value) => !value.date || (value.date >= earliest && value.date <= today), {
      error: 'Pick a day from the last 14 days',
      path: ['date'],
    })
    .refine((value) => !value.date || !isWeekendKey(value.date), {
      error: 'That day is a weekend',
      path: ['date'],
    })
    .refine(
      (value) => visible(value.type, value.date).checkIn !== 'required' || value.checkIn !== '',
      { error: 'Enter the time you arrived', path: ['checkIn'] },
    )
    .refine(
      (value) => visible(value.type, value.date).checkOut !== 'required' || value.checkOut !== '',
      { error: 'Enter the time you left', path: ['checkOut'] },
    )
    .refine(
      (value) =>
        value.type !== 'WRONG_TIME' || value.checkIn !== '' || value.checkOut !== '',
      { error: 'Enter the time you want to change', path: ['checkIn'] },
    )
    .refine(
      (value) => {
        const shown = visible(value.type, value.date);
        const both = shown.checkIn !== 'hidden' && shown.checkOut !== 'hidden';
        return !both || value.checkIn === '' || value.checkOut === '' || value.checkOut > value.checkIn;
      },
      { error: 'The check-out must be after the check-in', path: ['checkOut'] },
    );
}

type CorrectionValues = z.infer<ReturnType<typeof buildSchema>>;

function toInput(values: CorrectionValues, today: string): CorrectionInput {
  const shown = fieldsFor(values.type, values.date === today);

  return {
    type: values.type,
    date: values.date,
    ...(shown.checkIn !== 'hidden' && values.checkIn ? { checkIn: values.checkIn } : {}),
    ...(shown.checkOut !== 'hidden' && values.checkOut ? { checkOut: values.checkOut } : {}),
    reason: values.reason,
    ...(values.evidenceUrl ? { evidenceUrl: values.evidenceUrl } : {}),
  };
}

interface CorrectionFormProps {
  initialDate?: string;
  initialType?: CorrectionType;
  onClose: () => void;
}

function CorrectionForm({ initialDate, initialType, onClose }: CorrectionFormProps) {
  const [today] = useState(() => cairoDateKey());
  const schema = useMemo(() => buildSchema(today), [today]);
  const create = useCreateCorrection();
  const { data: route } = useLeaveApprovers(true);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<CorrectionValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: initialType ?? 'MISSING_CHECK_OUT',
      date: initialDate ?? latestWorkday(today),
      checkIn: '',
      checkOut: '',
      reason: '',
      evidenceUrl: '',
    },
  });
  const type = useWatch({ control, name: 'type' });
  const date = useWatch({ control, name: 'date' });
  const shown = fieldsFor(type, date === today);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await create.mutateAsync(toInput(values, today));
      toast.success(result.status === 'APPROVED' ? 'Correction applied' : 'Correction requested');
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 text-sm text-slate-700">
      {route && (
        <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
          {describeCorrectionRoute(route)}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Day" htmlFor="date" error={errors.date?.message}>
          <input id="date" type="date" min={windowStart(today)} max={today} {...register('date')} />
        </Field>
        <Field label="What happened?" htmlFor="type" error={errors.type?.message}>
          <select id="type" {...register('type')}>
            {CORRECTION_TYPES.map((value) => (
              <option key={value} value={value}>
                {CORRECTION_TYPE_LABELS[value]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {(shown.checkIn !== 'hidden' || shown.checkOut !== 'hidden') && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {shown.checkIn !== 'hidden' && (
            <Field
              label={shown.checkIn === 'optional' ? 'Arrived at (optional)' : 'Arrived at'}
              htmlFor="checkIn"
              error={errors.checkIn?.message}
            >
              <input id="checkIn" type="time" {...register('checkIn')} />
            </Field>
          )}
          {shown.checkOut !== 'hidden' && (
            <Field
              label={shown.checkOut === 'optional' ? 'Left at (optional)' : 'Left at'}
              htmlFor="checkOut"
              error={errors.checkOut?.message}
            >
              <input id="checkOut" type="time" {...register('checkOut')} />
            </Field>
          )}
          <p className="text-xs text-slate-400 sm:col-span-2">Times are in Cairo time.</p>
        </div>
      )}

      <Field label="Reason" htmlFor="reason" error={errors.reason?.message}>
        <textarea
          id="reason"
          rows={3}
          placeholder="Briefly explain what went wrong..."
          className="resize-none"
          {...register('reason')}
        />
      </Field>

      <Field label="Link that backs it up (optional)" htmlFor="evidenceUrl" error={errors.evidenceUrl?.message}>
        <input
          id="evidenceUrl"
          type="url"
          placeholder="https://..."
          {...register('evidenceUrl')}
        />
      </Field>

      <div className="flex gap-3 pt-2">
        <button type="button" onClick={onClose} className="btn-secondary flex-1">
          Cancel
        </button>
        <button
          type="submit"
          disabled={create.isPending}
          className="btn-primary flex flex-1 items-center justify-center gap-2 disabled:opacity-50"
        >
          {create.isPending ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            <SendIcon className="size-4" />
          )}
          {create.isPending ? 'Sending...' : 'Send request'}
        </button>
      </div>
    </form>
  );
}

interface CorrectionModalProps {
  open: boolean;
  onClose: () => void;
  initialDate?: string;
  initialType?: CorrectionType;
}

export default function CorrectionModal({
  open,
  onClose,
  initialDate,
  initialType,
}: CorrectionModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Request a correction"
      subtitle="Your manager reviews it before attendance changes"
      maxWidth="max-w-lg"
    >
      <CorrectionForm initialDate={initialDate} initialType={initialType} onClose={onClose} />
    </Modal>
  );
}
