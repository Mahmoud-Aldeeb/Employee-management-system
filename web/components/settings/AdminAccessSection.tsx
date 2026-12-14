'use client';

import { Loader2Icon, UserPlusIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import {
  useAdminAccounts,
  useGrantAdminAccess,
  useLinkAdminEmployee,
  useSetAdminPermissions,
} from '@/hooks/use-admin-access';
import { useEmployeeDirectory } from '@/hooks/use-employees';
import { getErrorMessage } from '@/lib/errors';
import {
  ALL_ADMIN_PERMISSIONS,
  PERMISSION_HINTS,
  PERMISSION_LABELS,
} from '@/lib/permissions';
import type { AdminAccount, AdminPermission } from '@/types';

interface PermissionBoxesProps {
  value: AdminPermission[];
  disabled?: boolean;
  onToggle: (permission: AdminPermission, checked: boolean) => void;
}

function PermissionBoxes({ value, disabled, onToggle }: PermissionBoxesProps) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {ALL_ADMIN_PERMISSIONS.map((permission) => (
        <label
          key={permission}
          title={PERMISSION_HINTS[permission]}
          className={`flex items-center gap-2 text-sm ${disabled ? 'text-slate-400' : 'text-slate-700'}`}
        >
          <input
            type="checkbox"
            className="size-4 w-4 p-0"
            checked={value.includes(permission)}
            disabled={disabled}
            onChange={(event) => onToggle(permission, event.target.checked)}
          />
          {PERMISSION_LABELS[permission]}
        </label>
      ))}
    </div>
  );
}

function nextPermissions(
  current: AdminPermission[],
  permission: AdminPermission,
  checked: boolean,
): AdminPermission[] {
  const without = current.filter((entry) => entry !== permission);
  return checked ? [...without, permission] : without;
}

export default function AdminAccessSection() {
  const { data: accounts, isPending, isError, error } = useAdminAccounts();
  const { data: directory } = useEmployeeDirectory();
  const setPermissions = useSetAdminPermissions();
  const linkEmployee = useLinkAdminEmployee();
  const grant = useGrantAdminAccess();
  const [grantEmployeeId, setGrantEmployeeId] = useState('');
  const [grantPermissions, setGrantPermissions] = useState<AdminPermission[]>([]);

  useEffect(() => {
    if (isError) toast.error(getErrorMessage(error, 'Failed to load admin accounts'));
  }, [isError, error]);

  const employees = useMemo(
    () => (directory ?? []).filter((entry) => !entry.isDeleted),
    [directory],
  );
  const promotable = useMemo(
    () => employees.filter((entry) => entry.role !== 'ADMIN'),
    [employees],
  );

  const changePermissions = async (
    account: AdminAccount,
    permission: AdminPermission,
    checked: boolean,
  ) => {
    try {
      await setPermissions.mutateAsync({
        id: account.id,
        permissions: nextPermissions(account.permissions, permission, checked),
      });
      toast.success(`Permissions updated for ${account.email}`);
    } catch (changeError) {
      toast.error(getErrorMessage(changeError));
    }
  };

  const changeEmployee = async (account: AdminAccount, employeeId: string) => {
    try {
      await linkEmployee.mutateAsync({ id: account.id, employeeId: employeeId || null });
      toast.success(
        employeeId
          ? 'Admin account linked to the employee record'
          : 'Employee link removed',
      );
    } catch (linkError) {
      toast.error(getErrorMessage(linkError));
    }
  };

  const grantAccess = async () => {
    if (!grantEmployeeId) {
      toast.error('Choose the employee who should become an admin');
      return;
    }

    try {
      await grant.mutateAsync({
        employeeId: grantEmployeeId,
        permissions: grantPermissions,
      });
      setGrantEmployeeId('');
      setGrantPermissions([]);
      toast.success('Admin access granted');
    } catch (grantError) {
      toast.error(getErrorMessage(grantError));
    }
  };

  return (
    <div className="card max-w-3xl p-4 sm:p-6">
      <div className="mb-5 border-b border-slate-100 pb-4">
        <h2 className="text-base font-medium text-slate-900">Team access</h2>
        <p className="mt-1 text-sm text-slate-500">
          Admin accounts and what each one may do. The owner admin always keeps all
          three permissions.
        </p>
      </div>

      {isPending ? (
        <Loading fullScreen={false} />
      ) : !accounts || accounts.length === 0 ? (
        <p className="py-4 text-sm text-slate-500">No admin accounts yet</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {accounts.map((account) => (
            <li key={account.id} className="py-4">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-medium text-slate-900">{account.email}</span>
                {account.isOwnerAdmin && (
                  <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                    Owner
                  </span>
                )}
                {account.employee ? (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                    Also an employee
                  </span>
                ) : (
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                    Admin only
                  </span>
                )}
              </div>

              <PermissionBoxes
                value={account.permissions}
                disabled={account.isOwnerAdmin || setPermissions.isPending}
                onToggle={(permission, checked) =>
                  void changePermissions(account, permission, checked)
                }
              />

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                <label
                  htmlFor={`employee-${account.id}`}
                  className="text-sm text-slate-600 sm:w-52"
                >
                  Linked employee record
                </label>
                <select
                  id={`employee-${account.id}`}
                  className="sm:max-w-sm"
                  value={account.employee?.id ?? ''}
                  disabled={linkEmployee.isPending}
                  onChange={(event) =>
                    void changeEmployee(account, event.target.value)
                  }
                >
                  <option value="">Not linked</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {`${employee.firstName} ${employee.lastName} - ${employee.position}`}
                    </option>
                  ))}
                </select>
              </div>
              {account.employee && (
                <p className="mt-1 text-xs text-slate-500">
                  This account can also clock in, request leave and see the payslips
                  of that employee record.
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5">
        <h3 className="text-sm font-medium text-slate-900">
          Give an employee admin access
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          The employee keeps their attendance and leave and gains the admin area with
          the permissions you tick.
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            aria-label="Employee who becomes an admin"
            className="sm:max-w-sm"
            value={grantEmployeeId}
            onChange={(event) => setGrantEmployeeId(event.target.value)}
          >
            <option value="">Choose an employee</option>
            {promotable.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {`${employee.firstName} ${employee.lastName} - ${employee.position}`}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void grantAccess()}
            disabled={grant.isPending}
            className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {grant.isPending ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <UserPlusIcon className="size-4" />
            )}
            Give admin access
          </button>
        </div>
        <div className="mt-3">
          <PermissionBoxes
            value={grantPermissions}
            onToggle={(permission, checked) =>
              setGrantPermissions((current) =>
                nextPermissions(current, permission, checked),
              )
            }
          />
        </div>
      </div>
    </div>
  );
}
