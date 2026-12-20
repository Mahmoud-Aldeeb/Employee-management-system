'use client';

import { CalendarDaysIcon, FileTextIcon, MailIcon, PencilIcon, Trash2Icon } from 'lucide-react';
import { useT } from '@/components/i18n/LocaleProvider';
import type { Employee } from '@/types';

interface EmployeeCardProps {
  employee: Employee;
  onEdit: (employee: Employee) => void;
  onDelete: (employee: Employee) => void;
  onResendInvite: (employee: Employee) => void;
  onDocuments?: (employee: Employee) => void;
  onLeave?: (employee: Employee) => void;
}

export default function EmployeeCard({
  employee,
  onEdit,
  onDelete,
  onResendInvite,
  onDocuments,
  onLeave,
}: EmployeeCardProps) {
  const t = useT();
  const fullName = `${employee.firstName} ${employee.lastName}`;
  const initials = `${employee.firstName[0] ?? ''}${employee.lastName[0] ?? ''}`.toUpperCase();
  const invited = Boolean(employee.user?.invitedAt) && !employee.isDeleted;

  return (
    <div className="card card-hover relative overflow-hidden">
      <div className="flex h-32 items-center justify-center bg-linear-to-br from-slate-100 to-slate-50 sm:aspect-4/3 sm:h-auto">
        <div className="flex size-20 items-center justify-center rounded-full bg-linear-to-br from-indigo-100 to-slate-100">
          <span className="text-2xl font-medium text-indigo-400">{initials}</span>
        </div>
      </div>

      <div className="absolute left-3 top-3 flex gap-2">
        <span className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur-sm">
          {employee.department || t('employees.remote')}
        </span>
        {employee.staffNumber && (
          <span
            className="rounded-lg bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-500 shadow-sm backdrop-blur-sm"
            dir="ltr"
          >
            {employee.staffNumber}
          </span>
        )}
        {employee.isDeleted && (
          <span className="rounded bg-red-500/60 px-2.5 py-1 text-xs font-medium text-white">
            {t('employees.badge.deleted')}
          </span>
        )}
        {invited && (
          <span className="rounded bg-amber-500/90 px-2.5 py-1 text-xs font-medium text-white">
            {t('employees.badge.invited')}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 p-4 sm:p-5">
        <div className="min-w-0 grow basis-40">
          <h3 className="truncate text-slate-900">{fullName}</h3>
          <p className="truncate text-xs text-slate-500">{employee.position}</p>
          {employee.managerName && (
            <p className="truncate text-xs text-slate-400">
              {t('employees.reportsTo', { name: employee.managerName })}
            </p>
          )}
        </div>
        {!employee.isDeleted && (
          <div className="flex shrink-0 gap-1.5">
            {invited && (
              <button
                type="button"
                onClick={() => onResendInvite(employee)}
                aria-label={t('employees.resendInvite', { name: fullName })}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-amber-200 hover:text-amber-600"
              >
                <MailIcon className="size-4" />
              </button>
            )}
            {onLeave && (
              <button
                type="button"
                onClick={() => onLeave(employee)}
                aria-label={t('employees.leaveFor', { name: fullName })}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
              >
                <CalendarDaysIcon className="size-4" />
              </button>
            )}
            {onDocuments && (
              <button
                type="button"
                onClick={() => onDocuments(employee)}
                aria-label={t('employees.documentsFor', { name: fullName })}
                className="flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
              >
                <FileTextIcon className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(employee)}
              aria-label={t('employees.edit', { name: fullName })}
              className="flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
            >
              <PencilIcon className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(employee)}
              aria-label={t('employees.delete', { name: fullName })}
              className="flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:border-rose-200 hover:text-rose-600"
            >
              <Trash2Icon className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
