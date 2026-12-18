'use client';

import { DownloadIcon, Loader2Icon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useCurrency } from '@/components/CurrencyProvider';
import { componentName } from '@/lib/salary';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Modal from '@/components/ui/Modal';
import {
  useDownloadPayrollSheet,
  usePayrollPreview,
  useRunPayroll,
} from '@/hooks/use-payroll';
import { getErrorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/format';
import { formatNumber, formatMonth } from '@/lib/i18n/format';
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
  const display = useDisplay();
  const { t, locale } = display;
  const [period, setPeriod] = useState(previousMonth);
  const preview = usePayrollPreview(period.month, period.year, open);
  const run = useRunPayroll();
  const download = useDownloadPayrollSheet();

  useEffect(() => {
    if (preview.isError) {
      toast.error(getErrorMessage(preview.error, t('payrollRun.previewLoadFailed')));
    }
  }, [preview.isError, preview.error, t]);

  const data = preview.data;
  const ready = data?.totals.ready ?? 0;
  const periodLabel = payrollPeriodName(
    period.month,
    period.year,
    display,
  );

  const handleRun = async () => {
    try {
      const result = await run.mutateAsync(period);
      toast.success(
        result.created === 0
          ? t('payrollRun.nothingNew', {
              name: result.name,
              count: formatNumber(locale, result.alreadyIssued),
            })
          : result.created === 1
            ? t('payrollRun.createdOne', { name: result.name })
            : t('payrollRun.created', {
                count: formatNumber(locale, result.created),
                name: result.name,
              }),
      );
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, t('payrollRun.runFailed')));
    }
  };

  const handleDownload = async () => {
    try {
      await download.mutateAsync(period);
    } catch (error) {
      toast.error(getErrorMessage(error, t('payrollRun.sheetFailed')));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('payrollRun.title')}
      subtitle={t('payrollRun.subtitle')}
      maxWidth="max-w-5xl"
    >
      <div className="space-y-4 text-sm text-slate-700">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-2 block">{t('payrollRun.month')}</span>
            <select
              aria-label={t('payrollRun.monthAria')}
              value={period.month}
              onChange={(event) =>
                setPeriod({ ...period, month: Number(event.target.value) })
              }
            >
              {MONTHS.map((month) => (
                <option key={month} value={month}>
                  {formatMonth(locale, new Date(2026, month - 1, 1)).replace(
                    /\s*\d{4}$/,
                    '',
                  )}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-2 block">{t('payrollRun.year')}</span>
            <select
              aria-label={t('payrollRun.yearAria')}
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
              {payrollRuleSummary(data.rules, display)} {t('payrollRun.rulesSuffix')}
            </p>
          )}
        </div>

        {preview.isPending ? (
          <div className="flex items-center justify-center py-12 text-slate-400">
            <Loader2Icon className="me-2 size-4 animate-spin" /> {t('payrollRun.working', { period: periodLabel })}
          </div>
        ) : !data ? (
          <p className="py-10 text-center text-slate-500">
            {t('payrollRun.previewFailed')}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="table-modern">
                <thead>
                  <tr>
                    <th>{t('payrollRun.employee')}</th>
                    <th className="hidden sm:table-cell">
                      {t('payrollRun.staffNumber')}
                    </th>
                    <th className="text-center">{t('payrollRun.absent')}</th>
                    <th className="text-center">{t('payrollRun.late')}</th>
                    <th className="text-end">{t('payrollRun.deductions')}</th>
                    <th>{t('payrollRun.reasons')}</th>
                    <th className="text-end">{t('payrollRun.net')}</th>
                    <th>{t('payrollRun.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lines.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('payrollRun.empty')}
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
                        <td
                          className={`${cellClass} hidden text-slate-500 sm:table-cell`}
                          dir="ltr"
                        >
                          {line.staffNumber || '—'}
                        </td>
                        <td className={`${cellClass} text-center`}>
                          {formatNumber(locale, line.absentDays)}
                        </td>
                        <td className={`${cellClass} text-center`}>
                          {formatNumber(locale, line.lateDays)}
                          {line.lateMinutes > 0 && (
                            <span className="block text-xs text-slate-400">
                              {t('payrollRun.minutes', {
                                count: formatNumber(locale, line.lateMinutes),
                              })}
                            </span>
                          )}
                        </td>
                        <td className={`${cellClass} text-end`}>
                          {formatMoney(line.deductions, currency)}
                        </td>
                        <td className={`${cellClass} max-w-xs text-xs text-slate-500`}>
                          {line.deductionLines.length === 0
                            ? '—'
                            : line.deductionLines.map((reason) => (
                                <span key={reason.label} className="block">
                                  {componentName(reason.label, display)}:{' '}
                                  {reason.detail} (
                                  {formatMoney(reason.amount, currency)})
                                </span>
                              ))}
                        </td>
                        <td className={`${cellClass} text-end font-medium text-slate-800`}>
                          {formatMoney(line.netSalary, currency)}
                        </td>
                        <td className={`${cellClass} text-xs text-slate-500`}>
                          {payrollLineStatus(line, display)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-medium text-slate-800">
                    <td className={cellClass}>
                      {t('payrollRun.total', {
                        ready: formatNumber(locale, data.totals.ready),
                        issued: formatNumber(locale, data.totals.issued),
                        skipped: formatNumber(locale, data.totals.skipped),
                      })}
                    </td>
                    <td className={cellClass} />
                    <td className={cellClass} />
                    <td className={`${cellClass} text-end`}>
                      {formatMoney(data.totals.deductions, currency)}
                    </td>
                    <td className={cellClass} />
                    <td className={`${cellClass} text-end`}>
                      {formatMoney(data.totals.netSalary, currency)}
                    </td>
                    <td className={cellClass} />
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="text-xs text-slate-500">
              {t('payrollRun.rerunNote', { period: periodLabel })}
            </p>
          </>
        )}

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t('payrollRun.cancel')}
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
            {t('payrollRun.download')}
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={run.isPending || ready === 0}
            className="btn-primary flex items-center justify-center disabled:opacity-50"
          >
            {run.isPending && <Loader2Icon className="me-2 size-4 animate-spin" />}
            {ready === 1
              ? t('payrollRun.createOne')
              : t('payrollRun.create', { count: formatNumber(locale, ready) })}
          </button>
        </div>
      </div>
    </Modal>
  );
}
