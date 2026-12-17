'use client';

import { format } from 'date-fns';
import { DownloadIcon, Loader2Icon, PrinterIcon } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { useCurrency } from '@/components/CurrencyProvider';
import { useDownloadPayslipPdf } from '@/hooks/use-payslips';
import { getErrorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/format';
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

  const handleDownload = async (payslip: Payslip) => {
    try {
      await downloadPdf.mutateAsync(payslip);
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not download the payslip'));
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              {isAdmin && <th>Employee</th>}
              <th>Period</th>
              <th className="hidden sm:table-cell">Basic Salary</th>
              <th>Net Salary</th>
              <th className="text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {payslips.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 5 : 4} className="py-12 text-center text-slate-400">
                  No payslips found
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
                  <td className="whitespace-nowrap text-slate-500">
                    {format(new Date(payslip.year, payslip.month - 1), 'MMMM yyyy')}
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
                          aria-label={`Download the PDF of the payslip for ${format(
                            new Date(payslip.year, payslip.month - 1),
                            'MMMM yyyy',
                          )}`}
                          className={`${actionClass} disabled:opacity-50`}
                        >
                          {downloadPdf.isPending ? (
                            <Loader2Icon className="mr-1.5 size-3 animate-spin" />
                          ) : (
                            <DownloadIcon className="mr-1.5 size-3" />
                          )}
                          PDF
                        </button>
                      ) : (
                        <span
                          className="text-xs text-slate-400"
                          title="The downloaded PDF cannot print Arabic letters"
                        >
                          Print only
                        </span>
                      )}
                      <Link
                        href={`/print/payslips/${payslip._id}`}
                        target="_blank"
                        className={actionClass}
                      >
                        <PrinterIcon className="mr-1.5 size-3" /> Print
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
