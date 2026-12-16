'use client';

import { format } from 'date-fns';
import { DownloadIcon, Loader2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useCurrency } from '@/components/CurrencyProvider';
import Modal from '@/components/ui/Modal';
import {
  useDownloadPayrollSheet,
  usePayrollPreview,
  useRunPayroll,
} from '@/hooks/use-payroll';
import { getErrorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/format';
import {
  MONTHS,
  payrollLineStatus,
  payrollPeriodName,
  payrollRuleSummary,
  previousMonth,
} from '@/lib/payroll';

interface PayrollRunModalProps {
  open: boolean;
  onClose: () => void;
}

const cellClass = 'px-3 py-2.5 align-top';

export default function PayrollRunModal({ open, onClose }: PayrollRunModalProps) {
  const currency = useCurrency();
  const [period, setPeriod] = useState(previousMonth);
  const preview = usePayrollPreview(period.month, period.year, open);
  const run = useRunPayroll();
  const download = useDownloadPayrollSheet();

  useEffect(() => {
    if (preview.isError) {
      toast.error(getErrorMessage(preview.error, 'Failed to load the payroll preview'));
    }
  }, [preview.isError, preview.error]);

  const data = preview.data;
  const ready = data?.totals.ready ?? 0;
  const periodLabel = payrollPeriodName(period.month, period.year);

  const handleRun = async () => {
    try {
      const result = await run.mutateAsync(period);
      toast.success(
        result.created === 0
          ? `Nothing new for ${result.name}: ${result.alreadyIssued} payslip(s) already exist`
          : `Created ${result.created} payslip(s) for ${result.name}`,
      );
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, 'The payroll run did not go through'));
    }
  };

  const handleDownload = async () => {
    try {
      await download.mutateAsync(period);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not build the spreadsheet'));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Run payroll"
      subtitle="Review what everyone is owed, then create the month's payslips in one go."
      maxWidth="max-w-5xl"
    >
      <div className="space-y-4 text-sm text-slate-700">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-2 block">Month</span>
            <select
              aria-label="Payroll month"
              value={period.month}
              onChange={(event) =>
                setPeriod({ ...period, month: Number(event.target.value) })
              }
            >
              {MONTHS.map((month) => (
                <option key={month} value={month}>
                  {format(new Date(2026, month - 1, 1), 'MMMM')}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-2 block">Year</span>
            <select
              aria-label="Payroll year"
              value={period.year}
              onChange={(event) =>
                setPeriod({ ...period, year: Number(event.target.value) })
              }
            >
              {[0, 1, 2].map((back) => {
                const year = new Date().getFullYear() - back;
                return (
                  <option key={year} value={year}>
                    {year}
                  </option>
                );
              })}
            </select>
          </label>
          {data && (
            <p className="text-xs text-slate-500 sm:max-w-sm">
              {payrollRuleSummary(data.rules)} Change this in Settings.
            </p>
          )}
        </div>

        {preview.isPending ? (
          <div className="flex items-center justify-center py-12 text-slate-400">
            <Loader2Icon className="mr-2 size-4 animate-spin" /> Working out {periodLabel}
          </div>
        ) : !data ? (
          <p className="py-10 text-center text-slate-500">
            Could not load the payroll preview
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="table-modern">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th className="text-center">Absent</th>
                    <th className="text-center">Late</th>
                    <th className="text-right">Deductions</th>
                    <th>Reasons</th>
                    <th className="text-right">Net pay</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lines.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nobody is on the payroll yet
                      </td>
                    </tr>
                  ) : (
                    data.lines.map((line) => (
                      <tr key={line.employeeId}>
                        <td className={cellClass}>
                          <span className="font-medium text-slate-900">
                            {line.firstName} {line.lastName}
                          </span>
                          <span className="block text-xs text-slate-400">
                            {line.position}
                          </span>
                        </td>
                        <td className={`${cellClass} text-center`}>{line.absentDays}</td>
                        <td className={`${cellClass} text-center`}>
                          {line.lateDays}
                          {line.lateMinutes > 0 && (
                            <span className="block text-xs text-slate-400">
                              {line.lateMinutes} min
                            </span>
                          )}
                        </td>
                        <td className={`${cellClass} text-right`}>
                          {formatMoney(line.deductions, currency)}
                        </td>
                        <td className={`${cellClass} max-w-xs text-xs text-slate-500`}>
                          {line.deductionLines.length === 0
                            ? '—'
                            : line.deductionLines.map((reason) => (
                                <span key={reason.label} className="block">
                                  {reason.label}: {reason.detail} (
                                  {formatMoney(reason.amount, currency)})
                                </span>
                              ))}
                        </td>
                        <td className={`${cellClass} text-right font-medium text-slate-800`}>
                          {formatMoney(line.netSalary, currency)}
                        </td>
                        <td className={`${cellClass} text-xs text-slate-500`}>
                          {payrollLineStatus(line)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-medium text-slate-800">
                    <td className={cellClass}>
                      Total ({data.totals.ready} to create, {data.totals.issued} already
                      issued, {data.totals.skipped} skipped)
                    </td>
                    <td className={cellClass} />
                    <td className={cellClass} />
                    <td className={`${cellClass} text-right`}>
                      {formatMoney(data.totals.deductions, currency)}
                    </td>
                    <td className={cellClass} />
                    <td className={`${cellClass} text-right`}>
                      {formatMoney(data.totals.netSalary, currency)}
                    </td>
                    <td className={cellClass} />
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="text-xs text-slate-500">
              Running {periodLabel} again later only adds the payslips that are still
              missing: a payslip that already exists is never changed.
            </p>
          </>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={download.isPending || !data}
            className="btn-secondary flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {download.isPending ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <DownloadIcon className="size-4" />
            )}
            Download Excel
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={run.isPending || ready === 0}
            className="btn-primary flex items-center justify-center disabled:opacity-50"
          >
            {run.isPending && <Loader2Icon className="mr-2 size-4 animate-spin" />}
            Create {ready} payslip{ready === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
