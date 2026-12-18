'use client';

import { DownloadIcon, Loader2Icon, PrinterIcon } from 'lucide-react';
import Link from '@/components/i18n/LocaleLink';
import { toast } from 'react-hot-toast';
import { useCurrency } from '@/components/CurrencyProvider';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useDownloadPayslipPdf } from '@/hooks/use-payslips';
import { getErrorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/format';
import { formatMonth } from '@/lib/i18n/format';
import { printsAsPdf } from '@/lib/printable';
import type { Payslip } from '@/types';

interface PayslipListProps {
  payslips: Payslip[];
  isAdmin: boolean;
}

const actionClass =
  'inline-flex items-center rounded bg-blue-50 px-3 py-2 text-xs font-medium text-blue-600 ring-1 ring-blue-600/10 transition-colors hover:bg-blue-100';

export default function PayslipList({ payslips, isAdmin }: PayslipListProps) {
  const downloadPdf = useDownloadPayslipPdf();
  const currency = useCurrency();
  const { t, locale } = useDisplay();

  const handleDownload = async (payslip: Payslip) => {
    try {
      await downloadPdf.mutateAsync(payslip);
    } catch (error) {
      toast.error(getErrorMessage(error, t('payslipList.downloadFailed')));
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              {isAdmin && <th>{t('payslipList.employee')}</th>}
              <th className="hidden sm:table-cell">{t('payslipList.staffNumber')}</th>
              <th>{t('payslipList.period')}</th>
              <th className="hidden sm:table-cell">{t('payslipList.basic')}</th>
              <th>{t('payslipList.net')}</th>
              <th className="text-center">{t('payslipList.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {payslips.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-slate-400">
                  {t('payslipList.empty')}
                </td>
              </tr>
            ) : (
              payslips.map((payslip) => (
                <tr key={payslip._id}>
                  {isAdmin && (
                    <td className="whitespace-nowrap text-slate-900">
                      {payslip.employee
                        ? `${payslip.employee.firstName} ${payslip.employee.lastName}`
                        : '—'}
                    </td>
                  )}
                  <td className="hidden whitespace-nowrap text-slate-500 sm:table-cell" dir="ltr">
                    {payslip.staffNumber || '—'}
                  </td>
                  <td className="whitespace-nowrap text-slate-500">
                    {formatMonth(locale, new Date(payslip.year, payslip.month - 1))}
                  </td>
                  <td className="hidden text-slate-500 sm:table-cell">
                    {formatMoney(payslip.basicSalary, currency)}
                  </td>
                  <td className="font-medium text-slate-800">
                    {formatMoney(payslip.netSalary, currency)}
                  </td>
                  <td>
                    <div className="flex items-center justify-center gap-2">
                      {printsAsPdf([
                        payslip.employee?.firstName,
                        payslip.employee?.lastName,
                      ]) ? (
                        <button
                          type="button"
                          onClick={() => void handleDownload(payslip)}
                          disabled={downloadPdf.isPending}
                          aria-label={t('payslipList.downloadFor', {
                            period: formatMonth(
                              locale,
                              new Date(payslip.year, payslip.month - 1),
                            ),
                          })}
                          className={`${actionClass} disabled:opacity-50`}
                        >
                          {downloadPdf.isPending ? (
                            <Loader2Icon className="me-1.5 size-3 animate-spin" />
                          ) : (
                            <DownloadIcon className="me-1.5 size-3" />
                          )}
                          PDF
                        </button>
                      ) : (
                        <span
                          className="text-xs text-slate-400"
                          title={t('payslipList.printOnlyHint')}
                        >
                          {t('payslipList.printOnly')}
                        </span>
                      )}
                      <Link
                        href={`/print/payslips/${payslip._id}`}
                        target="_blank"
                        className={actionClass}
                      >
                        <PrinterIcon className="me-1.5 size-3" /> {t('payslipList.print')}
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
