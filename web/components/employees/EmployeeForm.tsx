'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import SalaryComponentsEditor from '@/components/salary/SalaryComponentsEditor';
import Field from '@/components/ui/Field';
import { useSession } from '@/hooks/use-auth';
import { useDepartments } from '@/hooks/use-company-settings';
import { useDemoStatus } from '@/hooks/use-demo';
import { useCreateEmployee, useUpdateEmployee } from '@/hooks/use-employees';
import { getErrorMessage } from '@/lib/errors';
import type { Translator } from '@/lib/i18n/translate';
import { buildManagerOptions } from '@/lib/managers';
import {
  componentProblem,
  legacyComponents,
  toStoredComponents,
} from '@/lib/salary';
import type {
  DirectoryEntry,
  Employee,
  InviteStatus,
  SalaryComponent,
} from '@/types';

/** The fields and their rules, written in the language of the screen. */
function fieldsFor(t: Translator) {
  const amount = z
    .number({ error: t('employeeForm.error.amount') })
    .min(0, t('employeeForm.error.min'));
  const passwordRule = t('employeeForm.error.password');

  return {
    firstName: z.string().trim().min(1, t('employeeForm.error.firstName')),
    lastName: z.string().trim().min(1, t('employeeForm.error.lastName')),
    phone: z.string().trim().min(1, t('employeeForm.error.phone')),
    joinDate: z.string().min(1, t('employeeForm.error.joinDate')),
    bio: z.string(),
    position: z.string().trim().min(1, t('employeeForm.error.position')),
    basicSalary: amount,
    employmentStatus: z.enum(['ACTIVE', 'INACTIVE']),
    email: z.email(t('employeeForm.error.email')),
    role: z.enum(['EMPLOYEE', 'ADMIN']),
    sendInvite: z.boolean(),
    canCheckInAnywhere: z.boolean(),
    managerId: z.string(),
    department: z.string(),
    staffNumber: z
      .string()
      .trim()
      .refine(
        (value) => value === '' || /^[A-Za-z0-9][A-Za-z0-9/-]{1,19}$/.test(value),
        t('employeeForm.error.staffNumber'),
      ),
    password: z
      .string()
      .refine((value) => value === '' || value.length >= 8, passwordRule),
  };
}

type EmployeeFormFields = ReturnType<typeof fieldsFor>;
type EmployeeFormValues = z.infer<z.ZodObject<EmployeeFormFields>>;

/** The departments come from the company settings, not from the code. */
function departmentField(t: Translator, departments: readonly string[]) {
  return z
    .string()
    .refine(
      (value) => value === '' || departments.includes(value),
      t('employeeForm.error.department'),
    );
}

interface EmployeeFormProps {
  initialData?: Employee;
  directory?: readonly DirectoryEntry[];
  canViewSalaries?: boolean;
  onSuccess: () => void;
  onCancel: () => void;
}

function toDefaultValues(employee?: Employee): EmployeeFormValues {
  return {
    firstName: employee?.firstName ?? '',
    lastName: employee?.lastName ?? '',
    phone: employee?.phone ?? '',
    joinDate: employee?.joinDate ? employee.joinDate.slice(0, 10) : '',
    bio: employee?.bio ?? '',
    department: employee?.department ?? '',
    position: employee?.position ?? '',
    staffNumber: employee?.staffNumber ?? '',
    basicSalary: employee?.basicSalary ?? 0,
    employmentStatus: employee?.employmentStatus ?? 'ACTIVE',
    email: employee?.email ?? '',
    role: employee?.user?.role ?? 'EMPLOYEE',
    password: '',
    sendInvite: employee === undefined,
    canCheckInAnywhere: employee?.canCheckInAnywhere ?? false,
    managerId: employee?.managerId ?? '',
  };
}

function announceCreated(invite: InviteStatus | undefined, t: Translator) {
  if (invite === 'QUEUED') {
    toast.success(t('employeeForm.createdInvited'));
  } else if (invite === 'FAILED') {
    toast.error(t('employeeForm.createdInviteFailed'));
  } else {
    toast.success(t('employeeForm.created'));
  }
}

const sectionTitle = 'mb-5 border-b border-slate-100 pb-4 text-base font-medium text-slate-900 sm:mb-6';
const NO_ENTRIES: readonly DirectoryEntry[] = [];

const sectionGrid = 'grid grid-cols-1 gap-4 text-sm text-slate-700 sm:grid-cols-2 sm:gap-5';

export default function EmployeeForm({
  initialData,
  directory = NO_ENTRIES,
  canViewSalaries = true,
  onSuccess,
  onCancel,
}: EmployeeFormProps) {
  const display = useDisplay();
  const { t } = display;
  const isEdit = Boolean(initialData);
  const { data: session } = useSession();
  // Only the owner admin decides who gets admin access. Until the session is
  // known the field stays, so the form never flickers; a non-owner admin never
  // sees it once the session is loaded.
  const canManageRoles = session?.isOwnerAdmin !== false;
  const managerOptions = useMemo(
    () => buildManagerOptions(directory, initialData),
    [directory, initialData],
  );
  // The lines a salary is made of live outside the form schema: they are a
  // list the admin adds to and removes from, not a fixed set of fields.
  const [components, setComponents] = useState<SalaryComponent[]>(() =>
    initialData?.components?.length
      ? toStoredComponents(initialData.components)
      : legacyComponents(initialData?.allowances ?? 0, initialData?.deductions ?? 0),
  );
  const [salaryError, setSalaryError] = useState<string | null>(null);
  const demoStatus = useDemoStatus();
  const departments = useDepartments();
  // Keep a department that was renamed in the settings visible on the record
  // instead of quietly dropping it.
  const departmentOptions = useMemo(() => {
    const current = initialData?.department;
    if (current && !departments.includes(current)) {
      return [...departments, current];
    }
    return departments;
  }, [departments, initialData?.department]);
  const inviteAvailable = !isEdit && demoStatus.data === false;
  const schema = useMemo(() => {
    const fields = fieldsFor(t);
    const department = departmentField(t, departments);
    if (isEdit) return z.object({ ...fields, department });
    return z
      .object({ ...fields, department, password: z.string() })
      .refine(
        (values) =>
          (inviteAvailable && values.sendInvite) || values.password.length >= 8,
        { path: ['password'], error: t('employeeForm.error.password') },
      );
  }, [t, isEdit, inviteAvailable, departments]);
  const createEmployee = useCreateEmployee();
  const updateEmployee = useUpdateEmployee();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<EmployeeFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toDefaultValues(initialData),
  });
  const sendInvite = useWatch({ control, name: 'sendInvite' });
  const basicSalary = useWatch({ control, name: 'basicSalary' });
  const role = useWatch({ control, name: 'role' });
  const inviting = inviteAvailable && sendInvite;

  const onSubmit = handleSubmit(async (values) => {
    const {
      password,
      sendInvite: wantsInvite,
      department,
      employmentStatus,
      managerId,
      role: wantedRole,
      basicSalary,
      staffNumber,
      ...rest
    } = values;
    // An empty field asks for the next number, so it is not sent at all.
    const numberField = staffNumber.trim() ? { staffNumber: staffNumber.trim() } : {};
    if (canViewSalaries) {
      const problem = componentProblem(components, display);
      if (problem) {
        setSalaryError(problem);
        return;
      }
    }
    const salary = canViewSalaries
      ? { basicSalary, components: toStoredComponents(components) }
      : {};
    const roleField = canManageRoles ? { role: wantedRole } : {};
    const common = {
      ...rest,
      ...salary,
      ...roleField,
      ...numberField,
      ...(department ? { department } : {}),
    };
    const wantedManager = values.role === 'ADMIN' ? '' : managerId;
    const managerChange =
      wantedManager === (initialData?.managerId ?? '')
        ? {}
        : { managerId: wantedManager || null };

    try {
      if (initialData) {
        await updateEmployee.mutateAsync({
          id: initialData.id ?? initialData._id,
          input: {
            ...common,
            ...managerChange,
            employmentStatus,
            ...(password ? { password } : {}),
          },
        });
      } else {
        const created = await createEmployee.mutateAsync({
          ...common,
          ...managerChange,
          ...(inviteAvailable && wantsInvite ? {} : { password }),
        });
        announceCreated(created.invite, t);
      }
      onSuccess();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="animate-fade-in space-y-5 sm:space-y-6">
      <div className="card p-4 sm:p-6">
        <h3 className={sectionTitle}>{t('employeeForm.section.personal')}</h3>
        <div className={sectionGrid}>
          <Field label={t('employeeForm.firstName')} htmlFor="firstName" error={errors.firstName?.message}>
            <input id="firstName" type="text" autoComplete="given-name" {...register('firstName')} />
          </Field>
          <Field label={t('employeeForm.lastName')} htmlFor="lastName" error={errors.lastName?.message}>
            <input id="lastName" type="text" autoComplete="family-name" {...register('lastName')} />
          </Field>
          <Field label={t('employeeForm.phone')} htmlFor="phone" error={errors.phone?.message}>
            <input id="phone" type="tel" autoComplete="tel" {...register('phone')} />
          </Field>
          <Field label={t('employeeForm.joinDate')} htmlFor="joinDate" error={errors.joinDate?.message}>
            <input id="joinDate" type="date" {...register('joinDate')} />
          </Field>
          <Field
            label={t('employeeForm.bio')}
            htmlFor="bio"
            error={errors.bio?.message}
            className="sm:col-span-2"
          >
            <textarea
              id="bio"
              rows={3}
              placeholder={t('employeeForm.bioPlaceholder')}
              className="resize-none"
              {...register('bio')}
            />
          </Field>
        </div>
      </div>

      <div className="card p-4 sm:p-6">
        <h3 className={sectionTitle}>{t('employeeForm.section.employment')}</h3>
        <div className={sectionGrid}>
          <Field label={t('employeeForm.department')} htmlFor="department" error={errors.department?.message}>
            <select id="department" {...register('department')}>
              <option value="">{t('employeeForm.selectDepartment')}</option>
              {departmentOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('employeeForm.position')} htmlFor="position" error={errors.position?.message}>
            <input id="position" type="text" {...register('position')} />
          </Field>
          <Field
            label={t('employeeForm.staffNumber')}
            htmlFor="staffNumber"
            error={errors.staffNumber?.message}
            hint={t('employeeForm.staffNumberHint')}
          >
            <input
              id="staffNumber"
              type="text"
              autoComplete="off"
              dir="ltr"
              {...register('staffNumber')}
            />
          </Field>
          {canViewSalaries && (
            <>
              <Field
                label={t('employeeForm.basicSalary')}
                htmlFor="basicSalary"
                error={errors.basicSalary?.message}
              >
                <input
                  id="basicSalary"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  {...register('basicSalary', { valueAsNumber: true })}
                />
              </Field>
            </>
          )}
          {isEdit && (
            <Field
              label={t('employeeForm.state')}
              htmlFor="employmentStatus"
              error={errors.employmentStatus?.message}
            >
              <select id="employmentStatus" {...register('employmentStatus')}>
                <option value="ACTIVE">{t('employeeForm.active')}</option>
                <option value="INACTIVE">{t('employeeForm.inactive')}</option>
              </select>
            </Field>
          )}
          {role !== 'ADMIN' && (
            <Field
              label={t('employeeForm.reportsTo')}
              htmlFor="managerId"
              error={errors.managerId?.message}
              className="sm:col-span-2"
            >
              <select id="managerId" aria-describedby="managerId-hint" {...register('managerId')}>
                <option value="">{t('employeeForm.noManager')}</option>
                {managerOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p id="managerId-hint" className="mt-1.5 text-xs text-slate-500">
                {t('employeeForm.managerHint')}
              </p>
            </Field>
          )}
          <div className="flex items-start gap-3 sm:col-span-2">
            <input
              id="canCheckInAnywhere"
              type="checkbox"
              aria-describedby="canCheckInAnywhere-hint"
              className="mt-0.5 size-4 w-4 shrink-0 p-0"
              {...register('canCheckInAnywhere')}
            />
            <div>
              <label htmlFor="canCheckInAnywhere" className="block">
                {t('employeeForm.anywhere')}
              </label>
              <p id="canCheckInAnywhere-hint" className="mt-0.5 text-xs text-slate-500">
                {t('employeeForm.anywhereHint')}
              </p>
            </div>
          </div>
        </div>
      </div>

      {canViewSalaries && (
        <div className="card p-4 sm:p-6">
          <h3 className={sectionTitle}>{t('employeeForm.section.salary')}</h3>
          <p className="mb-4 -mt-2 text-xs text-slate-500">
            {t('employeeForm.salaryNote')}
          </p>
          <SalaryComponentsEditor
            basicSalary={basicSalary}
            components={components}
            onChange={(next) => {
              setComponents(next);
              setSalaryError(null);
            }}
          />
          {salaryError && (
            <p role="alert" className="mt-3 text-xs font-medium text-red-600">
              {salaryError}
            </p>
          )}
        </div>
      )}

      <div className="card p-4 sm:p-6">
        <h3 className={sectionTitle}>{t('employeeForm.section.account')}</h3>
        <div className={sectionGrid}>
          <Field
            label={t('employeeForm.workEmail')}
            htmlFor="email"
            error={errors.email?.message}
            className="sm:col-span-2"
          >
            <input id="email" type="email" autoComplete="off" {...register('email')} />
          </Field>
          {inviteAvailable && (
            <div className="flex items-start gap-3 sm:col-span-2">
              <input
                id="sendInvite"
                type="checkbox"
                aria-describedby="sendInvite-hint"
                className="mt-0.5 size-4 w-4 shrink-0 p-0"
                {...register('sendInvite')}
              />
              <div>
                <label htmlFor="sendInvite" className="block">
                  {t('employeeForm.sendInvite')}
                </label>
                <p id="sendInvite-hint" className="mt-0.5 text-xs text-slate-500">
                  {t('employeeForm.sendInviteHint')}
                </p>
              </div>
            </div>
          )}
          {!inviting && (
            <Field
              label={
                isEdit ? t('employeeForm.changePassword') : t('employeeForm.password')
              }
              htmlFor="password"
              error={errors.password?.message}
            >
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                placeholder={
                  isEdit ? t('employeeForm.keepPassword') : undefined
                }
                {...register('password')}
              />
            </Field>
          )}
          {canManageRoles && (
            <Field
              label={t('employeeForm.role')}
              htmlFor="role"
              error={errors.role?.message}
              className="sm:col-span-2"
            >
              <select id="role" aria-describedby="role-hint" {...register('role')}>
                <option value="EMPLOYEE">{t('employeeForm.role.employee')}</option>
                <option value="ADMIN">{t('employeeForm.role.admin')}</option>
              </select>
              <p id="role-hint" className="mt-1.5 text-xs text-slate-500">
                {t('employeeForm.roleHint')}
              </p>
            </Field>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          {t('employeeForm.cancel')}
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary flex items-center justify-center disabled:opacity-50"
        >
          {isSubmitting && <Loader2Icon className="mr-2 size-4 animate-spin" />}
          {isEdit ? t('employeeForm.update') : t('employeeForm.create')}
        </button>
      </div>
    </form>
  );
}