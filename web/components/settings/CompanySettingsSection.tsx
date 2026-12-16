'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { BuildingIcon, Loader2Icon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import Loading from '@/components/Loading';
import Field from '@/components/ui/Field';
import {
  useCompanySettings,
  useUpdateCompanySettings,
} from '@/hooks/use-company-settings';
import { CURRENCIES, DAY_NAMES } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import type { CompanySettings } from '@/types';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const schema = z.object({
  companyName: z
    .string()
    .trim()
    .min(1, 'Enter the company name')
    .max(120, 'Keep the name under 120 characters'),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, 'Use a three-letter code like EGP'),
  workdayStart: z.string().regex(TIME, 'Choose a start time'),
  workdayEnd: z.string().regex(TIME, 'Choose an end time'),
  lateGraceMinutes: z
    .number({ error: 'Enter the grace in minutes' })
    .int('Use whole minutes')
    .min(0, 'The grace cannot be negative')
    .max(120, 'Keep the grace at 120 minutes or less'),
  weekendDays: z.array(z.number().int().min(0).max(6)),
  absencePayDays: z
    .number({ error: 'Enter the days of pay an absence costs' })
    .min(0, 'It cannot be negative')
    .max(31, 'Keep it at 31 days or less'),
  latenessPolicy: z.enum(['NONE', 'PER_LATE_DAY', 'PRORATED']),
  latenessPayDays: z
    .number({ error: 'Enter the days of pay a late day costs' })
    .min(0, 'It cannot be negative')
    .max(31, 'Keep it at 31 days or less'),
  payrollDaysPerMonth: z
    .number({ error: 'Enter the days a month is divided by' })
    .int('Use whole days')
    .min(1, 'A month has at least one day')
    .max(31, 'Keep it at 31 days or less'),
  departments: z.array(
    z.object({
      name: z
        .string()
        .trim()
        .min(1, 'Name the department')
        .max(60, 'Keep the name under 60 characters'),
    }),
  ),
});

type FormValues = z.infer<typeof schema>;

function toValues(settings: CompanySettings): FormValues {
  return {
    companyName: settings.companyName,
    currency: settings.currency,
    workdayStart: settings.workdayStart,
    workdayEnd: settings.workdayEnd,
    lateGraceMinutes: settings.lateGraceMinutes,
    weekendDays: [...settings.weekendDays],
    departments: settings.departments.map((name) => ({ name })),
    absencePayDays: settings.absencePayDays,
    latenessPolicy: settings.latenessPolicy,
    latenessPayDays: settings.latenessPayDays,
    payrollDaysPerMonth: settings.payrollDaysPerMonth,
  };
}

/** The checks that span more than one field of the form. */
function crossProblem(values: FormValues) {
  if (values.workdayStart >= values.workdayEnd) {
    return 'The workday must start before it ends';
  }
  if (values.weekendDays.length > 6) {
    return 'Keep at least one working day in the week';
  }
  if (values.departments.length === 0) return 'Add at least one department';

  const names = values.departments.map((department) =>
    department.name.trim().toLowerCase(),
  );
  if (new Set(names).size !== names.length) {
    return 'A department is listed twice';
  }
  return null;
}

export default function CompanySettingsSection() {
  const { data, isPending, isError, error } = useCompanySettings();
  const updateSettings = useUpdateCompanySettings();
  const [problem, setProblem] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      companyName: '',
      currency: 'EGP',
      workdayStart: '09:00',
      workdayEnd: '17:00',
      lateGraceMinutes: 0,
      weekendDays: [5, 6],
      departments: [],
      absencePayDays: 0,
      latenessPolicy: 'NONE',
      latenessPayDays: 0,
      payrollDaysPerMonth: 30,
    },
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'departments',
  });
  const weekendDays = useWatch({ control, name: 'weekendDays' }) ?? [];
  const latenessPolicy = useWatch({ control, name: 'latenessPolicy' });

  useEffect(() => {
    if (data) reset(toValues(data));
  }, [data, reset]);

  useEffect(() => {
    if (isError) {
      toast.error(getErrorMessage(error, 'Failed to load the company settings'));
    }
  }, [isError, error]);

  const toggleDay = (day: number, checked: boolean) => {
    setValue(
      'weekendDays',
      checked
        ? [...weekendDays, day].sort((first, second) => first - second)
        : weekendDays.filter((value) => value !== day),
      { shouldDirty: true },
    );
    setProblem(null);
  };

  const onSubmit = handleSubmit(async (values) => {
    const invalid = crossProblem(values);
    if (invalid) {
      setProblem(invalid);
      return;
    }
    setProblem(null);

    try {
      await updateSettings.mutateAsync({
        companyName: values.companyName.trim(),
        currency: values.currency,
        workdayStart: values.workdayStart,
        workdayEnd: values.workdayEnd,
        lateGraceMinutes: values.lateGraceMinutes,
        weekendDays: values.weekendDays,
        departments: values.departments.map((department) =>
          department.name.trim(),
        ),
        absencePayDays: values.absencePayDays,
        latenessPolicy: values.latenessPolicy,
        latenessPayDays: values.latenessPayDays,
        payrollDaysPerMonth: values.payrollDaysPerMonth,
      });
      toast.success('Company settings saved');
    } catch (submitError) {
      toast.error(getErrorMessage(submitError));
    }
  });

  return (
    <section
      aria-labelledby="company-settings-title"
      className="card mb-6 max-w-3xl p-4 sm:p-6"
    >
      <div className="mb-5 border-b border-slate-100 pb-4">
        <h2
          id="company-settings-title"
          className="flex items-center gap-2 text-base font-medium text-slate-900"
        >
          <BuildingIcon className="size-5 text-slate-400" /> Company settings
        </h2>
        <p className="mt-1 max-w-xl text-sm text-slate-500">
          The workday, weekend days, departments and currency the rest of the app
          follows: late and absence checks, leave day counting, every amount and
          the employee form.
        </p>
      </div>

      {isPending ? (
        <Loading fullScreen={false} />
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
            <Field
              label="Company name"
              htmlFor="companyName"
              error={errors.companyName?.message}
              className="sm:col-span-2"
            >
              <input id="companyName" type="text" {...register('companyName')} />
            </Field>
            <Field
              label="Currency"
              htmlFor="currency"
              error={errors.currency?.message}
            >
              <input
                id="currency"
                type="text"
                list="currency-codes"
                maxLength={3}
                className="uppercase"
                {...register('currency')}
              />
              <datalist id="currency-codes">
                {CURRENCIES.map((code) => (
                  <option key={code} value={code} />
                ))}
              </datalist>
            </Field>
            <p className="self-end text-xs text-slate-500">
              Every amount on screen and on a payslip is written in this
              currency, with two decimals.
            </p>
            <Field
              label="Workday starts"
              htmlFor="workdayStart"
              error={errors.workdayStart?.message}
            >
              <input id="workdayStart" type="time" {...register('workdayStart')} />
            </Field>
            <Field
              label="Workday ends"
              htmlFor="workdayEnd"
              error={errors.workdayEnd?.message}
            >
              <input id="workdayEnd" type="time" {...register('workdayEnd')} />
            </Field>
            <Field
              label="Late grace (minutes)"
              htmlFor="lateGraceMinutes"
              error={errors.lateGraceMinutes?.message}
            >
              <input
                id="lateGraceMinutes"
                type="number"
                inputMode="numeric"
                min={0}
                max={120}
                step={1}
                {...register('lateGraceMinutes', { valueAsNumber: true })}
              />
            </Field>
            <p className="self-end text-xs text-slate-500">
              A check-in is late after the workday start plus this grace.
            </p>
          </div>

          <fieldset>
            <legend className="mb-2 block text-sm text-slate-700">
              Weekend days
            </legend>
            <div className="flex flex-wrap gap-2">
              {DAY_NAMES.map((name, day) => (
                <label
                  key={name}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-4 p-0"
                    checked={weekendDays.includes(day)}
                    onChange={(event) => toggleDay(day, event.target.checked)}
                  />
                  {name}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Nobody is expected to work on these days, and leave does not count
              them.
            </p>
          </fieldset>

          <fieldset className="border-t border-slate-100 pt-5">
            <legend className="mb-2 block text-sm text-slate-700">Payroll</legend>
            <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
              <Field
                label="Payroll days a month"
                htmlFor="payrollDaysPerMonth"
                error={errors.payrollDaysPerMonth?.message}
              >
                <input
                  id="payrollDaysPerMonth"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={31}
                  step={1}
                  {...register('payrollDaysPerMonth', { valueAsNumber: true })}
                />
              </Field>
              <p className="self-end text-xs text-slate-500">
                A monthly salary is divided by this to get a day of pay.
              </p>
              <Field
                label="Days of pay an absence costs"
                htmlFor="absencePayDays"
                error={errors.absencePayDays?.message}
              >
                <input
                  id="absencePayDays"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={31}
                  step={0.5}
                  {...register('absencePayDays', { valueAsNumber: true })}
                />
              </Field>
              <p className="self-end text-xs text-slate-500">
                One means an absent day costs a full day of pay. Zero charges
                nothing.
              </p>
              <Field
                label="Lateness"
                htmlFor="latenessPolicy"
                error={errors.latenessPolicy?.message}
              >
                <select id="latenessPolicy" {...register('latenessPolicy')}>
                  <option value="NONE">Not charged</option>
                  <option value="PER_LATE_DAY">A share of a day per late day</option>
                  <option value="PRORATED">The minutes late, pro rata</option>
                </select>
              </Field>
              {latenessPolicy === 'PER_LATE_DAY' ? (
                <Field
                  label="Days of pay a late day costs"
                  htmlFor="latenessPayDays"
                  error={errors.latenessPayDays?.message}
                >
                  <input
                    id="latenessPayDays"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={31}
                    step={0.5}
                    {...register('latenessPayDays', { valueAsNumber: true })}
                  />
                </Field>
              ) : (
                <p className="self-end text-xs text-slate-500">
                  Pro rata charges the minutes someone was late against the length
                  of the workday.
                </p>
              )}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 block text-sm text-slate-700">
              Departments
            </legend>
            <ul className="space-y-2">
              {fields.map((field, index) => (
                <li key={field.id} className="flex items-center gap-2">
                  <input
                    aria-label={`Department ${index + 1}`}
                    {...register(`departments.${index}.name`)}
                  />
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Remove department ${index + 1}`}
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-rose-200 hover:text-rose-600"
                  >
                    <Trash2Icon className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
            {errors.departments && (
              <p className="mt-1.5 text-xs text-rose-600">
                {errors.departments.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => append({ name: '' })}
              className="btn-secondary mt-3 flex items-center gap-2 text-sm"
            >
              <PlusIcon className="size-4" /> Add department
            </button>
          </fieldset>

          {problem && (
            <p role="alert" className="text-sm text-rose-600">
              {problem}
            </p>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary flex items-center justify-center disabled:opacity-50"
            >
              {isSubmitting && <Loader2Icon className="mr-2 size-4 animate-spin" />}
              Save settings
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
