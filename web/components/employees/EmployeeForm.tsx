'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2Icon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import { z } from 'zod';
import SalaryComponentsEditor from '@/components/salary/SalaryComponentsEditor';
import Field from '@/components/ui/Field';
import { useSession } from '@/hooks/use-auth';
import { useDepartments } from '@/hooks/use-company-settings';
import { useDemoStatus } from '@/hooks/use-demo';
import { useCreateEmployee, useUpdateEmployee } from '@/hooks/use-employees';
import { getErrorMessage } from '@/lib/errors';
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

const amount = z.number({ error: 'Enter a valid number' }).min(0, 'Must be 0 or more');
const PASSWORD_RULE = 'Use at least 8 characters';

const baseFields = {
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  phone: z.string().trim().min(1, 'Phone number is required'),
  joinDate: z.string().min(1, 'Join date is required'),
  bio: z.string(),
  position: z.string().trim().min(1, 'Position is required'),
  basicSalary: amount,
  employmentStatus: z.enum(['ACTIVE', 'INACTIVE']),
  email: z.email('Enter a valid email address'),
  role: z.enum(['EMPLOYEE', 'ADMIN']),
  sendInvite: z.boolean(),
  canCheckInAnywhere: z.boolean(),
  managerId: z.string(),
};

/** The departments come from the company settings, not from the code. */
function departmentField(departments: readonly string[]) {
  return z
    .string()
    .refine(
      (value) => value === '' || departments.includes(value),
      'Choose a department from the company settings',
    );
}

const editFields = {
  ...baseFields,
  department: z.string(),
  password: z
    .string()
    .refine((value) => value === '' || value.length >= 8, PASSWORD_RULE),
};

type EmployeeFormValues = z.infer<z.ZodObject<typeof editFields>>;

const buildEditSchema = (departments: readonly string[]) =>
  z.object({ ...editFields, department: departmentField(departments) });

function buildCreateSchema(
  inviteAvailable: boolean,
  departments: readonly string[],
) {
  return z
    .object({
      ...editFields,
      department: departmentField(departments),
      password: z.string(),
    })
    .refine(
      (values) =>
        (inviteAvailable && values.sendInvite) || values.password.length >= 8,
      { path: ['password'], error: PASSWORD_RULE },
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

function announceCreated(invite: InviteStatus | undefined) {
  if (invite === 'QUEUED') {
    toast.success('Employee created. An invitation email is on its way.');
  } else if (invite === 'FAILED') {
    toast.error(
      'Employee created, but the invitation could not be sent. Use "Resend invite" on their card.',
    );
  } else {
    toast.success('Employee created');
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
  const schema = useMemo(
    () =>
      isEdit
        ? buildEditSchema(departments)
        : buildCreateSchema(inviteAvailable, departments),
    [isEdit, inviteAvailable, departments],
  );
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
      ...rest
    } = values;
    if (canViewSalaries) {
      const problem = componentProblem(components);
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
        announceCreated(created.invite);
      }
      onSuccess();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="animate-fade-in space-y-5 sm:space-y-6">
      <div className="card p-4 sm:p-6">
        <h3 className={sectionTitle}>Personal Information</h3>
        <div className={sectionGrid}>
          <Field label="First Name" htmlFor="firstName" error={errors.firstName?.message}>
            <input id="firstName" type="text" autoComplete="given-name" {...register('firstName')} />
          </Field>
          <Field label="Last Name" htmlFor="lastName" error={errors.lastName?.message}>
            <input id="lastName" type="text" autoComplete="family-name" {...register('lastName')} />
          </Field>
          <Field label="Phone Number" htmlFor="phone" error={errors.phone?.message}>
            <input id="phone" type="tel" autoComplete="tel" {...register('phone')} />
          </Field>
          <Field label="Join Date" htmlFor="joinDate" error={errors.joinDate?.message}>
            <input id="joinDate" type="date" {...register('joinDate')} />
          </Field>
          <Field
            label="Bio (Optional)"
            htmlFor="bio"
            error={errors.bio?.message}
            className="sm:col-span-2"
          >
            <textarea
              id="bio"
              rows={3}
              placeholder="Brief description..."
              className="resize-none"
              {...register('bio')}
            />
          </Field>
        </div>
      </div>

      <div className="card p-4 sm:p-6">
        <h3 className={sectionTitle}>Employment Details</h3>
        <div className={sectionGrid}>
          <Field label="Department" htmlFor="department" error={errors.department?.message}>
            <select id="department" {...register('department')}>
              <option value="">Select Department</option>
              {departmentOptions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Position" htmlFor="position" error={errors.position?.message}>
            <input id="position" type="text" {...register('position')} />
          </Field>
          {canViewSalaries && (
            <>
              <Field
                label="Basic Salary"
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
              label="State"
              htmlFor="employmentStatus"
              error={errors.employmentStatus?.message}
            >
              <select id="employmentStatus" {...register('employmentStatus')}>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </Field>
          )}
          {role !== 'ADMIN' && (
            <Field
              label="Reports to"
              htmlFor="managerId"
              error={errors.managerId?.message}
              className="sm:col-span-2"
            >
              <select id="managerId" aria-describedby="managerId-hint" {...register('managerId')}>
                <option value="">No manager (top of the hierarchy)</option>
                {managerOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p id="managerId-hint" className="mt-1.5 text-xs text-slate-500">
                The direct manager. Only active employees with the Employee role are listed.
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
                Can check in from anywhere
              </label>
              <p id="canCheckInAnywhere-hint" className="mt-0.5 text-xs text-slate-500">
                For field or remote staff who do not have to be at a work location to clock in.
              </p>
            </div>
          </div>
        </div>
      </div>

      {canViewSalaries && (
        <div className="card p-4 sm:p-6">
          <h3 className={sectionTitle}>Salary Components</h3>
          <p className="mb-4 -mt-2 text-xs text-slate-500">
            Everything the pay is made of beyond the basic salary. Each line has
            its own name and shows on the payslip, so insurance, tax and a loan
            are never one anonymous figure.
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
        <h3 className={sectionTitle}>Account Setup</h3>
        <div className={sectionGrid}>
          <Field
            label="Work Email"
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
                  Send an invitation email instead of setting a password
                </label>
                <p id="sendInvite-hint" className="mt-0.5 text-xs text-slate-500">
                  The employee chooses their own password from a link that works once and expires
                  in 48 hours.
                </p>
              </div>
            </div>
          )}
          {!inviting && (
            <Field
              label={isEdit ? 'Change Password' : 'Password'}
              htmlFor="password"
              error={errors.password?.message}
            >
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                placeholder={isEdit ? 'Leave blank to keep current' : undefined}
                {...register('password')}
              />
            </Field>
          )}
          {canManageRoles && (
            <Field
              label="System Role"
              htmlFor="role"
              error={errors.role?.message}
              className="sm:col-span-2"
            >
              <select id="role" aria-describedby="role-hint" {...register('role')}>
                <option value="EMPLOYEE">Employee</option>
                <option value="ADMIN">Admin</option>
              </select>
              <p id="role-hint" className="mt-1.5 text-xs text-slate-500">
                A new admin starts with no permissions. Tick them in Settings, Team
                access.
              </p>
            </Field>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary flex items-center justify-center disabled:opacity-50"
        >
          {isSubmitting && <Loader2Icon className="mr-2 size-4 animate-spin" />}
          {isEdit ? 'Update Employee' : 'Create Employee'}
        </button>
      </div>
    </form>
  );
}