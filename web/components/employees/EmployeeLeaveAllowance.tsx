'use client';

import { Loader2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Field from '@/components/ui/Field';
import {
  useClearLeaveAllowance,
  useEmployeeLeaveBalance,
  useSetLeaveAllowance,
} from '@/hooks/use-leave-allowance';
import { getErrorMessage } from '@/lib/errors';
import { formatNumber } from '@/lib/i18n/format';
import type { LeaveBalance } from '@/types';

interface EmployeeLeaveAllowanceProps {
  employeeId: string;
}

function BalanceRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-900">{value}</dd>
    </div>
  );
}

export default function EmployeeLeaveAllowance({ employeeId }: EmployeeLeaveAllowanceProps) {
  const { t, locale } = useDisplay();
  const balance = useEmployeeLeaveBalance(employeeId);
  const setAllowance = useSetLeaveAllowance();
  const clearAllowance = useClearLeaveAllowance();
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (balance.isError) {
      toast.error(getErrorMessage(balance.error, t('employees.leaveLoadFailed')));
    }
  }, [balance.isError, balance.error, t]);

  if (balance.isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2Icon className="size-4 animate-spin" /> {t('employees.leaveLoading')}
      </p>
    );
  }

  const data = balance.data as LeaveBalance | undefined;
  if (!data) return null;

  const save = async () => {
    const count = Number(days);
    if (days.trim() === '' || !Number.isInteger(count) || count < 0 || count > 60) {
      setError(t('employees.leaveDaysError'));
      return;
    }
    if (reason.trim() === '') {
      setError(t('employees.leaveReasonError'));
      return;
    }
    setError(null);

    try {
      await setAllowance.mutateAsync({ employeeId, days: count, reason: reason.trim() });
      setDays('');
      setReason('');
      toast.success(t('employees.leaveSaved'));
    } catch (saveError) {
      toast.error(getErrorMessage(saveError, t('employees.leaveSaveFailed')));
    }
  };

  const clear = async () => {
    try {
      await clearAllowance.mutateAsync(employeeId);
      toast.success(t('employees.leaveCleared'));
    } catch (clearError) {
      toast.error(getErrorMessage(clearError, t('employees.leaveClearFailed')));
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-slate-50 px-4 py-3">
        <p className="text-2xl font-bold tracking-tight text-slate-900">
          {formatNumber(locale, Math.max(0, data.remaining))}{' '}
          <span className="text-sm font-normal text-slate-400">
            {t('balance.daysLeft', { entitlement: formatNumber(locale, data.entitlement) })}
          </span>
        </p>
        <dl className="mt-3 space-y-2">
          <BalanceRow
            label={t('employees.leaveEntitlement')}
            value={formatNumber(locale, data.entitlement)}
          />
          <BalanceRow label={t('balance.taken')} value={formatNumber(locale, data.taken)} />
          <BalanceRow label={t('balance.pending')} value={formatNumber(locale, data.pending)} />
          {data.carriedIn > 0 && (
            <BalanceRow
              label={t('employees.leaveCarriedIn')}
              value={formatNumber(locale, data.carriedIn)}
            />
          )}
        </dl>
        {data.allowance && (
          <p className="mt-3 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">
            {t('balance.allowanceSet', {
              reason: data.allowance.reason,
              name: data.allowance.setBy,
            })}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field
          label={t('employees.leaveDays')}
          htmlFor="leaveAllowanceDays"
          error={error === t('employees.leaveDaysError') ? error : undefined}
        >
          <input
            id="leaveAllowanceDays"
            type="number"
            inputMode="numeric"
            min={0}
            max={60}
            step={1}
            value={days}
            onChange={(event) => setDays(event.target.value)}
          />
        </Field>
        <Field
          label={t('employees.leaveReason')}
          htmlFor="leaveAllowanceReason"
          error={error === t('employees.leaveReasonError') ? error : undefined}
          hint={t('employees.leaveReasonHint')}
        >
          <input
            id="leaveAllowanceReason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
      </div>

      <p className="text-xs text-slate-500">{t('employees.leaveNote')}</p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={save}
          disabled={setAllowance.isPending}
          className="btn-primary text-sm"
        >
          {setAllowance.isPending && <Loader2Icon className="size-4 animate-spin" />}
          {t('employees.leaveSave')}
        </button>
        {data.allowance && (
          <button
            type="button"
            onClick={clear}
            disabled={clearAllowance.isPending}
            className="btn-secondary text-sm"
          >
            {t('employees.leaveClear')}
          </button>
        )}
      </div>
    </div>
  );
}
