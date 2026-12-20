'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { BuildingIcon, Loader2Icon, PlusIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Field from '@/components/ui/Field';
import {
  useCompanySettings,
  useUpdateCompanySettings,
} from '@/hooks/use-company-settings';
import { CURRENCIES } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { formatWeekday } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { Translator } from '@/lib/i18n/translate';
import type { CompanySettings } from '@/types';
import SettingsGroup from './SettingsGroup';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** One week of days, so the checkboxes carry the language's own day names. */
const WEEK = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, 7 + index));

/** A leave allowance in whole days, the same range the server accepts. */
const leaveDays = (t: Translator) =>
  z
    .number({ error: t('company.error.leaveDays') })
    .int(t('company.error.leaveDays'))
    .min(0, t('company.error.leaveDays'))
    .max(60, t('company.error.leaveDays'));

const schemaFor = (t: Translator) =>
  z.object({
    companyName: z
      .string()
      .trim()
      .min(1, t('company.error.name'))
      .max(120, t('company.error.nameLong')),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, t('company.error.currency')),
    workdayStart: z.string().regex(TIME, t('company.error.start')),
    workdayEnd: z.string().regex(TIME, t('company.error.end')),
    lateGraceMinutes: z
      .number({ error: t('company.error.grace') })
      .int(t('company.error.wholeMinutes'))
      .min(0, t('company.error.negative'))
      .max(120, t('company.error.graceMax')),
    weekendDays: z.array(z.number().int().min(0).max(6)),
    absencePayDays: z
      .number({ error: t('company.error.absenceDays') })
      .min(0, t('company.error.notNegative'))
      .max(31, t('company.error.max31')),
    latenessPolicy: z.enum(['NONE', 'PER_LATE_DAY', 'PRORATED']),
    latenessPayDays: z
      .number({ error: t('company.error.lateDays') })
      .min(0, t('company.error.notNegative'))
      .max(31, t('company.error.max31')),
    payrollMonthBasis: z.enum(['FIXED_DAYS', 'WORKING_DAYS']),
    payrollDaysPerMonth: z
      .number({ error: t('company.error.payrollDays') })
      .int(t('company.error.wholeDays'))
      .min(1, t('company.error.monthAtLeastOne'))
      .max(31, t('company.error.max31')),
    departments: z.array(
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t('company.error.departmentName'))
          .max(60, t('company.error.departmentLong')),
      }),
    ),
    leaveAnnualFirstYear: leaveDays(t),
    leaveAnnualStandard: leaveDays(t),
    leaveAnnualSenior: leaveDays(t),
    leaveSeniorAfterYears: z
      .number({ error: t('company.error.seniorYears') })
      .int(t('company.error.seniorYears'))
      .min(1, t('company.error.seniorYears'))
      .max(50, t('company.error.seniorYears')),
    leaveAnnualWaitingMonths: z
      .number({ error: t('company.error.waitingMonths') })
      .int(t('company.error.waitingMonths'))
      .min(0, t('company.error.waitingMonths'))
      .max(24, t('company.error.waitingMonths')),
    leaveCasualPerYear: leaveDays(t),
    leaveCasualMaxPerRequest: leaveDays(t),
    leaveCarryOverEnabled: z.boolean(),
    leaveCarryOverMaxDays: leaveDays(t),
  });

type FormValues = z.infer<ReturnType<typeof schemaFor>>;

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
    payrollMonthBasis: settings.payrollMonthBasis,
    payrollDaysPerMonth: settings.payrollDaysPerMonth,
    leaveAnnualFirstYear: settings.leaveAnnualFirstYear,
    leaveAnnualStandard: settings.leaveAnnualStandard,
    leaveAnnualSenior: settings.leaveAnnualSenior,
    leaveSeniorAfterYears: settings.leaveSeniorAfterYears,
    leaveAnnualWaitingMonths: settings.leaveAnnualWaitingMonths,
    leaveCasualPerYear: settings.leaveCasualPerYear,
    leaveCasualMaxPerRequest: settings.leaveCasualMaxPerRequest,
    leaveCarryOverEnabled: settings.leaveCarryOverEnabled,
    leaveCarryOverMaxDays: settings.leaveCarryOverMaxDays,
  };
}

/** The checks that span more than one field of the form. */
function crossProblem(values: FormValues): MessageKey | null {
  if (values.workdayStart >= values.workdayEnd) return 'company.problem.order';
  if (values.weekendDays.length > 6) return 'company.problem.weekend';
  if (values.departments.length === 0) return 'company.problem.noDepartments';

  const names = values.departments.map((department) =>
    department.name.trim().toLowerCase(),
  );
  if (new Set(names).size !== names.length) return 'company.problem.duplicate';

  if (
    values.leaveAnnualFirstYear > values.leaveAnnualStandard ||
    values.leaveAnnualStandard > values.leaveAnnualSenior
  ) {
    return 'company.problem.leaveOrder';
  }
  if (values.leaveCasualMaxPerRequest > values.leaveCasualPerYear) {
    return 'company.problem.casualPerRequest';
  }
  return null;
}

export default function CompanySettingsSection() {
  const { locale, t } = useDisplay();
  const { data, isPending, isError, error } = useCompanySettings();
  const updateSettings = useUpdateCompanySettings();
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const schema = useMemo(() => schemaFor(t), [t]);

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
      payrollMonthBasis: 'FIXED_DAYS',
      payrollDaysPerMonth: 30,
      leaveAnnualFirstYear: 15,
      leaveAnnualStandard: 21,
      leaveAnnualSenior: 30,
      leaveSeniorAfterYears: 10,
      leaveAnnualWaitingMonths: 6,
      leaveCasualPerYear: 7,
      leaveCasualMaxPerRequest: 2,
    },
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'departments',
  });
  const weekendDays = useWatch({ control, name: 'weekendDays' }) ?? [];
  const latenessPolicy = useWatch({ control, name: 'latenessPolicy' });
  const payrollMonthBasis = useWatch({ control, name: 'payrollMonthBasis' });

  useEffect(() => {
    if (data) reset(toValues(data));
  }, [data, reset]);

  useEffect(() => {
    if (isError) {
      toast.error(getErrorMessage(error, t('company.loadFailed')));
    }
  }, [isError, error, t]);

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
        payrollMonthBasis: values.payrollMonthBasis,
        payrollDaysPerMonth: values.payrollDaysPerMonth,
        leaveAnnualFirstYear: values.leaveAnnualFirstYear,
        leaveAnnualStandard: values.leaveAnnualStandard,
        leaveAnnualSenior: values.leaveAnnualSenior,
        leaveSeniorAfterYears: values.leaveSeniorAfterYears,
        leaveAnnualWaitingMonths: values.leaveAnnualWaitingMonths,
        leaveCasualPerYear: values.leaveCasualPerYear,
        leaveCasualMaxPerRequest: values.leaveCasualMaxPerRequest,
        leaveCarryOverEnabled: values.leaveCarryOverEnabled,
        leaveCarryOverMaxDays: values.leaveCarryOverMaxDays,
      });
      toast.success(t('company.saved'));
    } catch (submitError) {
      toast.error(getErrorMessage(submitError));
    }
  });

  return (
    <section
      aria-labelledby="company-settings-title"
      className="card p-4 sm:p-6"
    >
      <div className="mb-5 border-b border-slate-100 pb-4">
        <h2
          id="company-settings-title"
          className="flex items-center gap-2 text-base font-medium text-slate-900"
        >
          <BuildingIcon className="size-5 text-slate-400" /> {t('company.title')}
        </h2>
        <p className="mt-1 max-w-xl text-sm text-slate-500">{t('company.subtitle')}</p>
      </div>

      {isPending ? (
        <Loading fullScreen={false} />
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <SettingsGroup title={t('company.group.company')}>
            <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
              <Field
                label={t('company.name')}
                htmlFor="companyName"
                error={errors.companyName?.message}
                className="sm:col-span-2"
              >
                <input id="companyName" type="text" {...register('companyName')} />
              </Field>
              <Field
                label={t('company.currency')}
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
              <p className="self-end text-xs text-slate-500">{t('company.currencyHint')}</p>
            </div>
          </SettingsGroup>

          <SettingsGroup title={t('company.group.workday')}>
            <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
              <Field
                label={t('company.workdayStart')}
                htmlFor="workdayStart"
                error={errors.workdayStart?.message}
              >
                <input id="workdayStart" type="time" {...register('workdayStart')} />
              </Field>
              <Field
                label={t('company.workdayEnd')}
                htmlFor="workdayEnd"
                error={errors.workdayEnd?.message}
              >
                <input id="workdayEnd" type="time" {...register('workdayEnd')} />
              </Field>
              <Field
                label={t('company.lateGrace')}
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
              <p className="self-end text-xs text-slate-500">{t('company.lateGraceHint')}</p>
            </div>
          </SettingsGroup>

          <SettingsGroup title={t('company.group.weekend')}>
            <div className="flex flex-wrap gap-2">
              {WEEK.map((date) => (
                <label
                  key={date.getDay()}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="size-4 p-0"
                    checked={weekendDays.includes(date.getDay())}
                    onChange={(event) => toggleDay(date.getDay(), event.target.checked)}
                  />
                  {formatWeekday(locale, date, 'long')}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">{t('company.weekendHint')}</p>
          </SettingsGroup>

          <SettingsGroup title={t('company.group.payroll')}>
            <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
              <Field
                label={t('company.payrollBasis')}
                htmlFor="payrollMonthBasis"
                error={errors.payrollMonthBasis?.message}
              >
                <select id="payrollMonthBasis" {...register('payrollMonthBasis')}>
                  <option value="FIXED_DAYS">{t('company.payrollBasis.fixed')}</option>
                  <option value="WORKING_DAYS">
                    {t('company.payrollBasis.workingDays')}
                  </option>
                </select>
              </Field>
              <p className="self-end text-xs text-slate-500">
                {t('company.payrollBasisHint')}
              </p>
              {payrollMonthBasis === 'FIXED_DAYS' ? (
                <>
                  <Field
                    label={t('company.payrollDays')}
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
                    {t('company.payrollDaysHint')}
                  </p>
                </>
              ) : null}
              <Field
                label={t('company.absencePayDays')}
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
                {t('company.absencePayDaysHint')}
              </p>
              <Field
                label={t('company.lateness')}
                htmlFor="latenessPolicy"
                error={errors.latenessPolicy?.message}
              >
                <select id="latenessPolicy" {...register('latenessPolicy')}>
                  <option value="NONE">{t('company.lateness.none')}</option>
                  <option value="PER_LATE_DAY">{t('company.lateness.perDay')}</option>
                  <option value="PRORATED">{t('company.lateness.prorated')}</option>
                </select>
              </Field>
              {latenessPolicy === 'PER_LATE_DAY' ? (
                <Field
                  label={t('company.latenessPayDays')}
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
                  {t('company.latenessHint')}
                </p>
              )}
            </div>
          </SettingsGroup>

          <SettingsGroup title={t('company.group.leave')}>
            <p className="mb-4 text-xs text-slate-500">{t('company.leaveHint')}</p>
            <div className="grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5">
              <Field
                label={t('company.leaveFirstYear')}
                htmlFor="leaveAnnualFirstYear"
                error={errors.leaveAnnualFirstYear?.message}
              >
                <input
                  id="leaveAnnualFirstYear"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  step={1}
                  {...register('leaveAnnualFirstYear', { valueAsNumber: true })}
                />
              </Field>
              <Field
                label={t('company.leaveStandard')}
                htmlFor="leaveAnnualStandard"
                error={errors.leaveAnnualStandard?.message}
              >
                <input
                  id="leaveAnnualStandard"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  step={1}
                  {...register('leaveAnnualStandard', { valueAsNumber: true })}
                />
              </Field>
              <Field
                label={t('company.leaveSenior')}
                htmlFor="leaveAnnualSenior"
                error={errors.leaveAnnualSenior?.message}
              >
                <input
                  id="leaveAnnualSenior"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  step={1}
                  {...register('leaveAnnualSenior', { valueAsNumber: true })}
                />
              </Field>
              <Field
                label={t('company.leaveSeniorAfter')}
                htmlFor="leaveSeniorAfterYears"
                error={errors.leaveSeniorAfterYears?.message}
              >
                <input
                  id="leaveSeniorAfterYears"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  step={1}
                  {...register('leaveSeniorAfterYears', { valueAsNumber: true })}
                />
              </Field>
              <Field
                label={t('company.leaveWaiting')}
                htmlFor="leaveAnnualWaitingMonths"
                error={errors.leaveAnnualWaitingMonths?.message}
              >
                <input
                  id="leaveAnnualWaitingMonths"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={24}
                  step={1}
                  {...register('leaveAnnualWaitingMonths', { valueAsNumber: true })}
                />
              </Field>
              <Field
                label={t('company.leaveCasualPerYear')}
                htmlFor="leaveCasualPerYear"
                error={errors.leaveCasualPerYear?.message}
              >
                <input
                  id="leaveCasualPerYear"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  step={1}
                  {...register('leaveCasualPerYear', { valueAsNumber: true })}
                />
              </Field>
              <Field
                label={t('company.leaveCasualPerRequest')}
                htmlFor="leaveCasualMaxPerRequest"
                error={errors.leaveCasualMaxPerRequest?.message}
              >
                <input
                  id="leaveCasualMaxPerRequest"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  step={1}
                  {...register('leaveCasualMaxPerRequest', { valueAsNumber: true })}
                />
              </Field>
              <label className="flex items-start gap-3 sm:col-span-2">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 p-0"
                  {...register('leaveCarryOverEnabled')}
                />
                <span>
                  <span className="font-medium text-slate-800">
                    {t('company.leaveCarryOver')}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    {t('company.leaveCarryOverHint')}
                  </span>
                </span>
              </label>
              <Field
                label={t('company.leaveCarryOverMax')}
                htmlFor="leaveCarryOverMaxDays"
                error={errors.leaveCarryOverMaxDays?.message}
              >
                <input
                  id="leaveCarryOverMaxDays"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={60}
                  step={1}
                  {...register('leaveCarryOverMaxDays', { valueAsNumber: true })}
                />
              </Field>
            </div>
          </SettingsGroup>

          <SettingsGroup title={t('company.departments')}>
            <ul className="space-y-2">
              {fields.map((field, index) => (
                <li key={field.id} className="flex items-center gap-2">
                  <input
                    aria-label={t('company.department', { index: index + 1 })}
                    {...register(`departments.${index}.name`)}
                  />
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={t('company.removeDepartment', { index: index + 1 })}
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
              <PlusIcon className="size-4" /> {t('company.addDepartment')}
            </button>
          </SettingsGroup>

          {problem && (
            <p role="alert" className="text-sm text-rose-600">
              {t(problem)}
            </p>
          )}

          <div className="flex justify-end border-t border-slate-100 pt-5">
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-primary flex w-full items-center justify-center disabled:opacity-50 sm:w-auto"
            >
              {isSubmitting && <Loader2Icon className="me-2 size-4 animate-spin" />}
              {t('company.save')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
