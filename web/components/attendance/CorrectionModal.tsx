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
import { useCompanySettings } from '@/hooks/use-company-settings';
import { useCreateCorrection } from '@/hooks/use-corrections';
import { useLeaveApprovers } from '@/hooks/use-leaves';
import {
  CORRECTION_TYPES,
  DEFAULT_WEEKEND_DAYS,
  correctionTypeLabel,
  describeCorrectionRoute,
  fieldsFor,
  isWeekendKey,
  latestWorkday,
  windowStart,
} from '@/lib/corrections';
import { cairoDateKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { Display } from '@/lib/i18n/display';
import type { CorrectionInput, CorrectionType } from '@/types';

function buildSchema(
  today: string,
  { t }: Display,
  weekendDays: readonly number[],
) {
  const earliest = windowStart(today);
  const visible = (type: CorrectionType, date: string) => fieldsFor(type, date === today);

  return z
    .object({
      type: z.enum(CORRECTION_TYPES),
      date: z.string().min(1, t('correctionForm.error.selectDay')),
      checkIn: z.string(),
      checkOut: z.string(),
      reason: z
        .string()
        .trim()
        .min(1, t('correctionForm.error.explain'))
        .max(500, t('correctionForm.error.tooLong')),
      evidenceUrl: z
        .string()
        .trim()
        .refine((value) => value === '' || /^https?:\/\/\S+$/i.test(value), {
          error: t('correctionForm.error.link'),
        }),
    })
    .refine((value) => !value.date || (value.date >= earliest && value.date <= today), {
      error: t('correctionForm.error.window'),
      path: ['date'],
    })
    .refine((value) => !value.date || !isWeekendKey(value.date, weekendDays), {
      error: t('correctionForm.error.weekend'),
      path: ['date'],
    })
    .refine(
      (value) => visible(value.type, value.date).checkIn !== 'required' || value.checkIn !== '',
      { error: t('correctionForm.error.arrival'), path: ['checkIn'] },
    )
    .refine(
      (value) => visible(value.type, value.date).checkOut !== 'required' || value.checkOut !== '',
      { error: t('correctionForm.error.departure'), path: ['checkOut'] },
    )
    .refine(
      (value) =>
        value.type !== 'WRONG_TIME' || value.checkIn !== '' || value.checkOut !== '',
      { error: t('correctionForm.error.change'), path: ['checkIn'] },
    )
    .refine(
      (value) => {
        const shown = visible(value.type, value.date);
        const both = shown.checkIn !== 'hidden' && shown.checkOut !== 'hidden';
        return !both || value.checkIn === '' || value.checkOut === '' || value.checkOut > value.checkIn;
      },
      { error: t('correctionForm.error.order'), path: ['checkOut'] },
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
  const display = useDisplay();
  const { t } = display;
  const [today] = useState(() => cairoDateKey());
  const [file, setFile] = useState<File | null>(null);
  const { data: settings } = useCompanySettings();
  const weekendDays = settings?.weekendDays ?? DEFAULT_WEEKEND_DAYS;
  const schema = useMemo(
    () => buildSchema(today, display, weekendDays),
    [today, display, weekendDays],
  );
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
      date: initialDate ?? latestWorkday(today, weekendDays),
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
      const input = toInput(values, today);
      const result = await create.mutateAsync(file ? { ...input, file } : input);
      toast.success(
        result.status === 'APPROVED' ? t('correctionForm.applied') : t('correctionForm.sent'),
      );
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5 text-sm text-slate-700">
      {route && (
        <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
          {describeCorrectionRoute(route, display)}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t('correctionForm.day')} htmlFor="date" error={errors.date?.message}>
          <input id="date" type="date" min={windowStart(today)} max={today} {...register('date')} />
        </Field>
        <Field label={t('correctionForm.type')} htmlFor="type" error={errors.type?.message}>
          <select id="type" {...register('type')}>
            {CORRECTION_TYPES.map((value) => (
              <option key={value} value={value}>
                {correctionTypeLabel(value, display)}
              </option>
            ))}
          </select>
        </Field>
      </div>

      {(shown.checkIn !== 'hidden' || shown.checkOut !== 'hidden') && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {shown.checkIn !== 'hidden' && (
            <Field
              label={
                shown.checkIn === 'optional'
                  ? t('correctionForm.arrivedAtOptional')
                  : t('correctionForm.arrivedAt')
              }
              htmlFor="checkIn"
              error={errors.checkIn?.message}
            >
              <input id="checkIn" type="time" {...register('checkIn')} />
            </Field>
          )}
          {shown.checkOut !== 'hidden' && (
            <Field
              label={
                shown.checkOut === 'optional'
                  ? t('correctionForm.leftAtOptional')
                  : t('correctionForm.leftAt')
              }
              htmlFor="checkOut"
              error={errors.checkOut?.message}
            >
              <input id="checkOut" type="time" {...register('checkOut')} />
            </Field>
          )}
          <p className="text-xs text-slate-400 sm:col-span-2">{t('correctionForm.cairoTime')}</p>
        </div>
      )}

      <Field label={t('correctionForm.reason')} htmlFor="reason" error={errors.reason?.message}>
        <textarea
          id="reason"
          rows={3}
          placeholder={t('correctionForm.reasonPlaceholder')}
          className="resize-none"
          {...register('reason')}
        />
      </Field>

      <Field
        label={t('correctionForm.evidence')}
        htmlFor="evidenceUrl"
        error={errors.evidenceUrl?.message}
      >
        <input
          id="evidenceUrl"
          type="url"
          placeholder="https://..."
          {...register('evidenceUrl')}
        />
      </Field>

      <Field
        label={t('correctionForm.attachFile')}
        htmlFor="correctionFile"
        error={undefined}
      >
        <input
          id="correctionFile"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </Field>
      <p className="text-xs text-slate-500">{t('correctionForm.attachHint')}</p>

      <div className="flex gap-3 pt-2">
        <button type="button" onClick={onClose} className="btn-secondary flex-1">
          {t('correctionForm.cancel')}
        </button>
        <button
          type="submit"
          disabled={create.isPending}
          className="btn-primary flex flex-1 items-center justify-center gap-2 disabled:opacity-50"
        >
          {create.isPending ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            <SendIcon className="size-4 rtl:rotate-180" />
          )}
          {create.isPending ? t('correctionForm.sending') : t('correctionForm.send')}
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
  const { t } = useDisplay();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('correctionForm.title')}
      subtitle={t('correctionForm.subtitle')}
      maxWidth="max-w-lg"
    >
      <CorrectionForm initialDate={initialDate} initialType={initialType} onClose={onClose} />
    </Modal>
  );
}
