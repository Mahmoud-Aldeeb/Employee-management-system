'use client';

import { DownloadIcon, Loader2Icon, PlusIcon, SearchIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import { useSession } from '@/hooks/use-auth';
import { useDebounce } from '@/hooks/use-debounce';
import { useEmployeeDirectory } from '@/hooks/use-employees';
import { usePayslipList } from '@/hooks/use-payslips';
import { getErrorMessage } from '@/lib/errors';
import { exportToCSV, type CsvColumn } from '@/lib/export-csv';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import type { Payslip } from '@/types';
import GeneratePayslipModal from './GeneratePayslipModal';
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
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const debouncedSearch = useDebounce(search, 400);
  const { data: session } = useSession();
  const isAdmin = session?.role === 'ADMIN';

  const isEmployee = session?.role === 'EMPLOYEE';
  const { data: mySalary } = useMySalary(isEmployee);

  const term = isAdmin ? debouncedSearch : '';
  const list = usePayslipList(term);
  const { data: directory } = useEmployeeDirectory(isAdmin);
  const employees = useMemo(
    () => (directory ?? []).filter((employee) => !employee.isDeleted),
    [directory],
  );
  const failed = list.isError && !list.data;

  useEffect(() => {
    if (failed) toast.error(getErrorMessage(list.error, 'Failed to load payslips'));
  }, [failed, list.error]);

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

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Payslips</h1>
          <p className="page-subtitle">
            {isAdmin ? 'Generate and manage employee payslips' : 'Your payslip history'}
          </p>
        </div>
        <div className="flex w-full gap-3 sm:w-auto">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="btn-secondary flex flex-1 items-center justify-center gap-2 disabled:opacity-50 sm:flex-none"
          >
            {exporting ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <DownloadIcon className="size-4" />
            )}{' '}
            Export CSV
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="btn-primary flex flex-1 items-center justify-center gap-2 sm:flex-none"
            >
              <PlusIcon className="size-4" /> Generate Payslip
            </button>
          )}
        </div>
      </div>

      {isEmployee && mySalary && <SalaryBreakdown salary={mySalary} className="mb-6 max-w-xl" />}
      {isAdmin && (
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
        <PayslipList payslips={list.items} isAdmin={isAdmin} />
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

      {isAdmin && (
        <GeneratePayslipModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          employees={employees}
        />
      )}
    </div>
  );
}