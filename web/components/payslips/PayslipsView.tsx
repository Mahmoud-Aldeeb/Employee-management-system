'use client';

import {
  DownloadIcon,
  FileSpreadsheetIcon,
  Loader2Icon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import PermissionNotice from '@/components/PermissionNotice';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import { useSession } from '@/hooks/use-auth';
import { useDebounce } from '@/hooks/use-debounce';
import { useEmployeeDirectory } from '@/hooks/use-employees';
import { usePayslipList, useDownloadPayslipsSheet } from '@/hooks/use-payslips';
import { getErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { exportToCSV, type CsvColumn } from '@/lib/export-csv';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import type { Payslip } from '@/types';
import GeneratePayslipModal from './GeneratePayslipModal';
import PayrollRunModal from './PayrollRunModal';
import PayslipList from './PayslipList';
import { useMySalary } from '@/hooks/use-salary';
import SalaryBreakdown from '../salary/SalaryBreakdown';

const EXPORT_COLUMNS: CsvColumn[] = [
  { label: 'Employee First Name', key: 'employee.firstName' },
  { label: 'Employee Last Name', key: 'employee.lastName' },
  { label: 'Month', key: 'month' },
  { label: 'Year', key: 'year' },
  { label: 'Basic Salary', key: 'basicSalary' },
  { label: 'Allowances', key: 'allowances' },
  { label: 'Deductions', key: 'deductions' },
  { label: 'Net Salary', key: 'netSalary' },
];

export default function PayslipsView() {
  const [modalOpen, setModalOpen] = useState(false);
  const [payrollOpen, setPayrollOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const debouncedSearch = useDebounce(search, 400);
  const { data: session } = useSession();
  const isAdmin = session?.role === 'ADMIN';
  const seesEveryPayslip = isAdmin && hasPermission(session, 'VIEW_SALARIES');
  const canRunPayroll = isAdmin && hasPermission(session, 'RUN_PAYROLL');
  // An admin linked to an employee record still sees that employee's payslips.
  const blocked = isAdmin && !seesEveryPayslip && !session?.employeeId;

  const { data: mySalary } = useMySalary(!seesEveryPayslip);
  const exportSheet = useDownloadPayslipsSheet();

  const term = seesEveryPayslip ? debouncedSearch : '';
  const list = usePayslipList(term);
  const { data: directory } = useEmployeeDirectory(seesEveryPayslip);
  const employees = useMemo(
    () => (directory ?? []).filter((employee) => !employee.isDeleted),
    [directory],
  );
  const failed = list.isError && !list.data && !blocked;

  useEffect(() => {
    if (failed) toast.error(getErrorMessage(list.error, 'Failed to load payslips'));
  }, [failed, list.error]);

  if (blocked) {
    return (
      <PermissionNotice title="Payslips are not available to this admin account">
        This account cannot view payslips. Ask the owner admin for the view salaries
        permission, or link the account to an employee record in Settings.
      </PermissionNotice>
    );
  }

  if (list.isPending) return <Loading fullScreen={false} />;

  if (!list.data) {
    return <p className="py-12 text-center text-slate-500">Failed to load payslips</p>;
  }

  const handleExport = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllPages<Payslip>('/payslips', term.trim() ? { search: term.trim() } : {});
      if (!exportToCSV(rows, 'payslips_report', EXPORT_COLUMNS)) {
        toast.error('No payslips to export');
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  const handleExportSheet = () => {
    if (list.items.length === 0) {
      toast.error('No payslips to export');
      return;
    }

    exportSheet.mutate(term, {
      onError: (error) => toast.error(getErrorMessage(error)),
    });
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Payslips</h1>
          <p className="page-subtitle">
            {seesEveryPayslip
              ? 'Generate and manage employee payslips'
              : 'Your payslip history'}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
          <button
            type="button"
            onClick={handleExportSheet}
            disabled={exportSheet.isPending}
            className="btn-secondary flex flex-1 items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50 sm:flex-none"
          >
            {exportSheet.isPending ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <FileSpreadsheetIcon className="size-4" />
            )}{' '}
            Export Excel
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center justify-center gap-2 whitespace-nowrap px-1 text-sm font-medium text-slate-500 transition-colors hover:text-indigo-600 disabled:opacity-50"
          >
            {exporting ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <DownloadIcon className="size-4" />
            )}{' '}
            Export CSV
          </button>
          {canRunPayroll && (
            <button
              type="button"
              onClick={() => setPayrollOpen(true)}
              className="btn-primary flex flex-1 items-center justify-center gap-2 sm:flex-none"
            >
              <PlayIcon className="size-4" /> Run payroll
            </button>
          )}
          {canRunPayroll && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn-secondary flex flex-1 items-center justify-center gap-2 sm:flex-none"
            >
              <PlusIcon className="size-4" /> Generate Payslip
            </button>
          )}
        </div>
      </div>

      {!seesEveryPayslip && mySalary && (
        <SalaryBreakdown salary={mySalary} className="mb-6 max-w-xl" />
      )}
      {seesEveryPayslip && (
        <div className="relative mb-4 max-w-md">
          <SearchIcon className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search payslips"
            placeholder="Search by employee name..."
            className="pl-10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      )}
      <div
        aria-busy={list.isPlaceholderData}
        className={list.isPlaceholderData ? 'opacity-60' : ''}
      >
        <PayslipList payslips={list.items} isAdmin={seesEveryPayslip} />
      </div>
      <InfiniteScrollFooter
        itemCount={list.items.length}
        pageCount={list.data.pages.length}
        hasNextPage={list.hasNextPage}
        isFetchingNextPage={list.isFetchingNextPage}
        isError={list.isFetchNextPageError}
        onLoadMore={() => {
          void list.fetchNextPage();
        }}
      />

      {canRunPayroll && (
        <PayrollRunModal
          open={payrollOpen}
          onClose={() => setPayrollOpen(false)}
        />
      )}

      {canRunPayroll && (
        <GeneratePayslipModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          employees={employees}
        />
      )}
    </div>
  );
}