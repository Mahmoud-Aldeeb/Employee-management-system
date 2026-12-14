'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { format } from 'date-fns';
import {
  CalendarDaysIcon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import Loading from '@/components/Loading';
import Field from '@/components/ui/Field';
import {
  useCreateHoliday,
  useDeleteHoliday,
  useHolidays,
  useUpdateHoliday,
} from '@/hooks/use-holidays';
import { dayFromKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import type { Holiday, HolidayInput } from '@/types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Enter the holiday name')
    .max(120, 'Keep the name under 120 characters'),
  date: z.string().regex(DAY, 'Choose the holiday date'),
  repeatsYearly: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = { name: '', date: '', repeatsYearly: false };

function toValues(holiday: Holiday): FormValues {
  return {
    name: holiday.name,
    date: holiday.date,
    repeatsYearly: holiday.repeatsYearly,
  };
}

export default function HolidaysSection() {
  const { data, isPending, isError, error } = useHolidays();
  const createHoliday = useCreateHoliday();
  const updateHoliday = useUpdateHoliday();
  const deleteHoliday = useDeleteHoliday();
  const [editing, setEditing] = useState<Holiday | null>(null);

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
      toast.error(getErrorMessage(error, 'Failed to load the public holidays'));
    }
  }, [isError, error]);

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
        toast.success('Holiday saved');
      } else {
        await createHoliday.mutateAsync(input);
        toast.success('Holiday added');
      }
      setEditing(null);
      reset(EMPTY);
    } catch (submitError) {
      toast.error(getErrorMessage(submitError));
    }
  });

  const remove = async (holiday: Holiday) => {
    if (!window.confirm(`Delete ${holiday.name}?`)) return;

    try {
      await deleteHoliday.mutateAsync(holiday.id);
      if (editing?.id === holiday.id) setEditing(null);
      toast.success('Holiday removed');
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
          <CalendarDaysIcon className="size-5 text-slate-400" /> Public holidays
        </h2>
        <p className="mt-1 max-w-xl text-sm text-slate-500">
          The days the company is closed. Nobody is marked absent on them, and
          leave does not count them.
        </p>
      </div>

      {isPending ? (
        <Loading fullScreen={false} />
      ) : (
        <>
          {holidays.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">
              No public holidays yet.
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
                      {format(dayFromKey(holiday.date), 'EEE, d MMM yyyy')}
                      {holiday.repeatsYearly && (
                        <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700">
                          Every year
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(holiday)}
                      aria-label={`Edit ${holiday.name}`}
                      className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                    >
                      <PencilIcon className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(holiday)}
                      aria-label={`Remove ${holiday.name}`}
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
              {editing ? `Editing ${editing.name}` : 'Add a holiday'}
            </p>

            <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
              <Field
                label="Holiday name"
                htmlFor="holidayName"
                error={errors.name?.message}
              >
                <input
                  id="holidayName"
                  type="text"
                  placeholder="Coptic Christmas"
                  {...register('name')}
                />
              </Field>
              <Field
                label="Date"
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
              Repeats every year
            </label>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {editing && (
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="btn-secondary flex items-center gap-2 text-sm"
                >
                  <XIcon className="size-4" /> Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary flex items-center justify-center disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2Icon className="mr-2 size-4 animate-spin" />
                ) : (
                  <PlusIcon className="mr-2 size-4" />
                )}
                {editing ? 'Save holiday' : 'Add holiday'}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
