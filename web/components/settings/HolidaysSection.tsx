'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  CalendarDaysIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Field from '@/components/ui/Field';
import {
  useCreateHoliday,
  useDeleteHoliday,
  useHolidays,
  useUpdateHoliday,
} from '@/hooks/use-holidays';
import { dayFromKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { formatWeekdayDate } from '@/lib/i18n/format';
import type { Translator } from '@/lib/i18n/translate';
import type { Holiday, HolidayInput } from '@/types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const schemaFor = (t: Translator) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, t('holidays.error.name'))
      .max(120, t('holidays.error.nameLong')),
    date: z.string().regex(DAY, t('holidays.error.date')),
    repeatsYearly: z.boolean(),
  });

type FormValues = z.infer<ReturnType<typeof schemaFor>>;

const EMPTY: FormValues = { name: '', date: '', repeatsYearly: false };

function toValues(holiday: Holiday): FormValues {
  return {
    name: holiday.name,
    date: holiday.date,
    repeatsYearly: holiday.repeatsYearly,
  };
}

export default function HolidaysSection() {
  const { locale, t } = useDisplay();
  const { data, isPending, isError, error } = useHolidays();
  const createHoliday = useCreateHoliday();
  const updateHoliday = useUpdateHoliday();
  const deleteHoliday = useDeleteHoliday();
  const [editing, setEditing] = useState<Holiday | null>(null);
  const schema = useMemo(() => schemaFor(t), [t]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: EMPTY,
  });

  useEffect(() => {
    if (isError) {
      toast.error(getErrorMessage(error, t('holidays.loadFailed')));
    }
  }, [isError, error, t]);

  useEffect(() => {
    reset(editing ? toValues(editing) : EMPTY);
  }, [editing, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const input: HolidayInput = {
      name: values.name.trim(),
      date: values.date,
      repeatsYearly: values.repeatsYearly,
    };

    try {
      if (editing) {
        await updateHoliday.mutateAsync({ id: editing.id, input });
        toast.success(t('holidays.saved'));
      } else {
        await createHoliday.mutateAsync(input);
        toast.success(t('holidays.added'));
      }
      setEditing(null);
      reset(EMPTY);
    } catch (submitError) {
      toast.error(getErrorMessage(submitError));
    }
  });

  const remove = async (holiday: Holiday) => {
    if (!window.confirm(t('holidays.deleteConfirm', { name: holiday.name }))) return;

    try {
      await deleteHoliday.mutateAsync(holiday.id);
      if (editing?.id === holiday.id) setEditing(null);
      toast.success(t('holidays.removed'));
    } catch (deleteError) {
      toast.error(getErrorMessage(deleteError));
    }
  };

  const holidays = data ?? [];

  return (
    <section
      aria-labelledby="holidays-title"
      className="card mb-6 max-w-3xl p-4 sm:p-6"
    >
      <div className="mb-5 border-b border-slate-100 pb-4">
        <h2
          id="holidays-title"
          className="flex items-center gap-2 text-base font-medium text-slate-900"
        >
          <CalendarDaysIcon className="size-5 text-slate-400" /> {t('holidays.title')}
        </h2>
        <p className="mt-1 max-w-xl text-sm text-slate-500">{t('holidays.subtitle')}</p>
      </div>

      {isPending ? (
        <Loading fullScreen={false} />
      ) : (
        <>
          {holidays.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
              {t('holidays.empty')}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {holidays.map((holiday) => (
                <li
                  key={holiday.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div>
                    <p className="font-medium text-slate-900">{holiday.name}</p>
                    <p className="text-sm text-slate-500">
                      {formatWeekdayDate(locale, dayFromKey(holiday.date))}
                      {holiday.repeatsYearly && (
                        <span className="ms-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                          {t('holidays.everyYear')}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(holiday)}
                      aria-label={t('holidays.editFor', { name: holiday.name })}
                      className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                    >
                      <PencilIcon className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(holiday)}
                      aria-label={t('holidays.removeFor', { name: holiday.name })}
                      className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-rose-200 hover:text-rose-600"
                    >
                      <Trash2Icon className="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4">
            <p className="text-sm font-medium text-slate-700">
              {editing
                ? t('holidays.editing', { name: editing.name })
                : t('holidays.add')}
            </p>

            <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
              <Field
                label={t('holidays.name')}
                htmlFor="holidayName"
                error={errors.name?.message}
              >
                <input
                  id="holidayName"
                  type="text"
                  placeholder={t('holidays.namePlaceholder')}
                  {...register('name')}
                />
              </Field>
              <Field
                label={t('holidays.date')}
                htmlFor="holidayDate"
                error={errors.date?.message}
              >
                <input id="holidayDate" type="date" {...register('date')} />
              </Field>
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="size-4 p-0"
                {...register('repeatsYearly')}
              />
              {t('holidays.repeats')}
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {editing && (
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="btn-secondary flex items-center gap-2 text-sm"
                >
                  <XIcon className="size-4" /> {t('holidays.cancel')}
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary flex items-center justify-center disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2Icon className="me-2 size-4 animate-spin" />
                ) : (
                  <PlusIcon className="me-2 size-4" />
                )}
                {editing ? t('holidays.save') : t('holidays.addButton')}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
