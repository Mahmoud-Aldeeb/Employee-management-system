'use client';

import { format } from 'date-fns';
import { DownloadIcon, Loader2Icon, PrinterIcon } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { useCurrency } from '@/components/CurrencyProvider';
import { componentName } from '@/lib/salary';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Loading from '@/components/Loading';
import { useCompanySettings } from '@/hooks/use-company-settings';
import { useDownloadPayslipPdf, usePayslip } from '@/hooks/use-payslips';
import { getErrorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/format';
import { formatMonth } from '@/lib/i18n/format';
import { printsAsPdf } from '@/lib/printable';

const labelClass = 'mb-1 text-xs text-slate-400 ltr:uppercase ltr:tracking-wider';
const valueClass = 'break-words font-semibold text-slate-900';
const headClass = 'px-4 py-3 text-xs text-slate-500 ltr:uppercase ltr:tracking-wider';

export default function PrintPayslipView() {
  const { id } = useParams<{ id: string }>();
  const currency = useCurrency();
  const display = useDisplay();
  const { t, locale } = display;
  const { data: payslip, isPending } = usePayslip(id);
  const { data: settings } = useCompanySettings();
  const downloadPdf = useDownloadPayslipPdf();

  const period = new Date(payslip?.year ?? 0, (payslip?.month ?? 1) - 1);
  const name = payslip
    ? `${payslip.employee?.firstName ?? ''} ${payslip.employee?.lastName ?? ''}`.trim()
    : '';

  // The browser names a saved page after its title, so the file that comes out
  // of Print is named like the one the server sends.
  const title = payslip
    ? t('printPayslip.documentTitle', {
        name,
        period: locale === 'ar' ? formatMonth(locale, period) : format(period, 'MM-yyyy'),
      })
    : '';

  useEffect(() => {
    if (title) document.title = title;
  }, [title]);

  if (isPending) return <Loading />;

  if (!payslip) {
    return <p className="py-12 text-center text-slate-500">{t('printPayslip.notFound')}</p>;
  }

  const earnings = payslip.earningLines ?? [];
  const reasons = payslip.deductionLines ?? [];
  const paidBasic = payslip.paidBasicSalary ?? payslip.basicSalary;
  const paidDays = payslip.paidDays ?? 0;
  const basisDays = payslip.basisDays ?? 0;
  const partialMonth = paidDays > 0 && basisDays > 0 && paidDays < basisDays;

  // The downloaded PDF is written with the standard PDF faces, which cannot
  // draw Arabic. When the slip holds such text it is printed from here instead.
  const canDownload = printsAsPdf([
    settings?.companyName,
    name,
    payslip.employee?.position,
    payslip.employee?.department,
    ...earnings.flatMap((line) => [line.label, line.detail]),
    ...reasons.flatMap((reason) => [reason.label, reason.detail]),
  ]);

  const handleDownload = async () => {
    try {
      await downloadPdf.mutateAsync(payslip);
    } catch (error) {
      toast.error(getErrorMessage(error, t('payslipList.downloadFailed')));
    }
  };

  return (
    <div className="print-sheet min-h-dvh bg-white">
      <div className="animate-fade-in mx-auto max-w-2xl p-4 sm:p-8">
        <div className="mb-6 border-b border-slate-200 pb-6 text-center sm:mb-8">
          {settings?.companyName && (
            <p className="text-sm font-medium text-slate-500" dir="auto">
              {settings.companyName}
            </p>
          )}
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t('printPayslip.heading')}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {formatMonth(locale, period)}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:mb-8 sm:grid-cols-2 sm:gap-6">
          <div>
            <p className={labelClass}>{t('printPayslip.employeeName')}</p>
            <p className={valueClass} dir="auto">
              {payslip.employee?.firstName} {payslip.employee?.lastName}
            </p>
          </div>
          <div>
            <p className={labelClass}>{t('printPayslip.staffNumber')}</p>
            <p className={valueClass} dir="ltr">
              {payslip.staffNumber || '—'}
            </p>
          </div>
          <div>
            <p className={labelClass}>{t('printPayslip.position')}</p>
            <p className={valueClass} dir="auto">
              {payslip.employee?.position}
            </p>
          </div>
          <div>
            <p className={labelClass}>{t('printPayslip.email')}</p>
            <p className={valueClass}>{payslip.employee?.email}</p>
          </div>
          <div>
            <p className={labelClass}>{t('printPayslip.period')}</p>
            <p className={valueClass}>{formatMonth(locale, period)}</p>
          </div>
        </div>

        <div className="mb-8 overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50">
                <th className={`${headClass} text-start`}>{t('printPayslip.description')}</th>
                <th className={`${headClass} text-end`}>{t('printPayslip.amount')}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-slate-100">
                <td className="px-4 py-3 text-slate-700">
                  {t('printPayslip.basic')}
                  {partialMonth ? (
                    <span className="block text-xs text-slate-400">
                      {t('printPayslip.partialMonth', {
                        paid: paidDays,
                        basis: basisDays,
                        rate: formatMoney(paidBasic / paidDays, currency),
                      })}
                    </span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-end font-medium text-slate-900">
                  {formatMoney(paidBasic, currency)}
                </td>
              </tr>
              {earnings.length > 0 ? (
                earnings.map((line) => (
                  <tr key={`earning-${line.label}`} className="border-t border-slate-100">
                    <td className="px-4 py-3 text-slate-700">
                      {componentName(line.label, display)}
                      {line.detail && (
                        <span className="block text-xs text-slate-400">
                          {line.detail}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-end font-medium text-slate-900">
                      + {formatMoney(line.amount, currency)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr className="border-t border-slate-100">
                  <td className="px-4 py-3 text-slate-700">{t('printPayslip.allowances')}</td>
                  <td className="px-4 py-3 text-end font-medium text-slate-900">
                    + {formatMoney(payslip.allowances, currency)}
                  </td>
                </tr>
              )}
              {reasons.map((reason) => (
                <tr key={reason.label} className="border-t border-slate-100">
                  <td className="px-4 py-3 text-slate-700">
                    {componentName(reason.label, display)}
                    {reason.detail && (
                      <span className="block text-xs text-slate-400">
                        {reason.detail}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-end font-medium text-slate-900">
                    - {formatMoney(reason.amount, currency)}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-slate-100">
                <td className="px-4 py-3 text-slate-700">{t('printPayslip.totalDeductions')}</td>
                <td className="px-4 py-3 text-end font-medium text-slate-900">
                  - {formatMoney(payslip.deductions, currency)}
                </td>
              </tr>
              <tr className="border-t-2 border-slate-200 bg-slate-50">
                <td className="px-4 py-4 font-bold text-slate-900">{t('printPayslip.net')}</td>
                <td className="p-4 text-end text-lg font-bold text-slate-900">
                  {formatMoney(payslip.netSalary, currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-col items-center justify-center gap-3 print:hidden sm:flex-row">
          <button
            type="button"
            className="btn-primary flex items-center justify-center gap-2"
            onClick={() => window.print()}
          >
            <PrinterIcon className="size-4" /> {t('printPayslip.print')}
          </button>
          {canDownload ? (
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={downloadPdf.isPending}
              className="btn-secondary flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {downloadPdf.isPending ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <DownloadIcon className="size-4" />
              )}
              {t('printPayslip.download')}
            </button>
          ) : (
            <p className="max-w-md text-center text-xs text-slate-500">
              {t('printPayslip.arabicNote')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}