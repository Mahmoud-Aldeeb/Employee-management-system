'use client';

import { DownloadIcon, Loader2Icon, PlusIcon, SearchIcon, UploadIcon } from 'lucide-react';
import Link from '@/components/i18n/LocaleLink';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import Modal from '@/components/ui/Modal';
import { useSession } from '@/hooks/use-auth';
import { useDebounce } from '@/hooks/use-debounce';
import { useDepartments } from '@/hooks/use-company-settings';
import { useDemoStatus } from '@/hooks/use-demo';
import {
  employeeListParams,
  useDeleteEmployee,
  useEmployeeDirectory,
  useEmployeeList,
  useResendInvite,
} from '@/hooks/use-employees';
import { getErrorMessage } from '@/lib/errors';
import { hasPermission } from '@/lib/permissions';
import { exportToCSV, type CsvColumn } from '@/lib/export-csv';
import { fetchAllPages } from '@/lib/fetch-all-pages';
import type { Employee } from '@/types';
import EmployeeCard from './EmployeeCard';
import EmployeeDocuments from './EmployeeDocuments';
import EmployeeForm from './EmployeeForm';

const EXPORT_COLUMNS: CsvColumn[] = [
  { label: 'First Name', key: 'firstName' },
  { label: 'Last Name', key: 'lastName' },
  { label: 'Email', key: 'email' },
  { label: 'Phone', key: 'phone' },
  { label: 'Position', key: 'position' },
  { label: 'Department', key: 'department' },
  { label: 'Status', key: 'employmentStatus' },
  { label: 'Basic Salary', key: 'basicSalary' },
];

export default function EmployeesView() {
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [editing, setEditing] = useState<Employee | null>(null);
  const [creating, setCreating] = useState(false);
  const [documentsFor, setDocumentsFor] = useState<Employee | null>(null);
  const [exporting, setExporting] = useState(false);

  const { data: session } = useSession();
  const canViewSalaries = hasPermission(session, 'VIEW_SALARIES');
  const departments = useDepartments();

  const debouncedSearch = useDebounce(search, 400);
  const filters = { department, search: debouncedSearch };
  const list = useEmployeeList(filters);
  const { data: directory } = useEmployeeDirectory();
  const deleteEmployee = useDeleteEmployee();
  const resendInvite = useResendInvite();
  useDemoStatus();

  const failed = list.isError && !list.data;
  const total = list.firstPage?.total;

  useEffect(() => {
    if (failed) toast.error(getErrorMessage(list.error, 'Failed to load employees'));
  }, [failed, list.error]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllPages<Employee>('/employees', employeeListParams(filters));
      const columns = canViewSalaries
        ? EXPORT_COLUMNS
        : EXPORT_COLUMNS.filter((column) => column.key !== 'basicSalary');
      if (!exportToCSV(rows, 'employees_report', columns)) {
        toast.error('No employees to export');
      }
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async (employee: Employee) => {
    if (!window.confirm(`Delete ${employee.firstName} ${employee.lastName}?`)) return;

    try {
      await deleteEmployee.mutateAsync(employee.id ?? employee._id);
      toast.success('Employee deleted');
    } catch (deleteError) {
      toast.error(getErrorMessage(deleteError));
    }
  };

  const handleResendInvite = async (employee: Employee) => {
    try {
      const { invite } = await resendInvite.mutateAsync(employee.id ?? employee._id);
      if (invite === 'QUEUED') {
        toast.success(`Invitation sent to ${employee.email}`);
      } else {
        toast.error('The invitation could not be sent. Try again in a moment.');
      }
    } catch (resendError) {
      toast.error(getErrorMessage(resendError));
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Employees</h1>
          <p className="page-subtitle">Manage your team members</p>
        </div>
        <div className="flex w-full gap-3 sm:w-auto">
          <Link
            href="/employees/import"
            className="btn-secondary flex flex-1 items-center justify-center gap-2 sm:flex-none"
          >
            <UploadIcon size={16} /> Import from Excel
          </Link>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="btn-secondary flex flex-1 items-center justify-center gap-2 disabled:opacity-50 sm:flex-none"
          >
            {exporting ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <DownloadIcon size={16} />
            )}{' '}
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="btn-primary flex flex-1 items-center justify-center gap-2 sm:flex-none"
          >
            <PlusIcon size={16} /> Add Employee
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search employees"
            placeholder="Search employees..."
            className="pl-10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <select
          aria-label="Filter by department"
          value={department}
          onChange={(event) => setDepartment(event.target.value)}
          className="sm:w-56"
        >
          <option value="">All Departments</option>
          {departments.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {list.isPending ? (
        <Loading fullScreen={false} />
      ) : failed ? (
        <p className="py-12 text-center text-slate-500">Failed to load employees</p>
      ) : (
        <>
          {total !== undefined && (
            <p className="mb-4 text-sm text-slate-500">
              {`${total} ${total === 1 ? 'employee' : 'employees'}`}
            </p>
          )}
          <div
            aria-busy={list.isPlaceholderData}
            className={`grid grid-cols-1 gap-4 transition-opacity sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4 ${list.isPlaceholderData ? 'opacity-60' : ''}`}
          >
            {list.items.length === 0 ? (
              <p className="col-span-full rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center text-slate-400">
                No employees found
              </p>
            ) : (
              list.items.map((employee) => (
                <EmployeeCard
                  key={employee._id}
                  employee={employee}
                  onEdit={setEditing}
                  onDelete={handleDelete}
                  onResendInvite={handleResendInvite}
                  onDocuments={setDocumentsFor}
                />
              ))
            )}
          </div>
          <InfiniteScrollFooter
            itemCount={list.items.length}
            pageCount={list.data?.pages.length ?? 0}
            hasNextPage={list.hasNextPage}
            isFetchingNextPage={list.isFetchingNextPage}
            isError={list.isFetchNextPageError}
            onLoadMore={() => {
              void list.fetchNextPage();
            }}
          />
        </>
      )}

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Add New Employee"
        subtitle="Create a user account and employee profile"
      >
        <EmployeeForm
          directory={directory}
          canViewSalaries={canViewSalaries}
          onSuccess={() => setCreating(false)}
          onCancel={() => setCreating(false)}
        />
      </Modal>

      <Modal
        open={documentsFor !== null}
        onClose={() => setDocumentsFor(null)}
        title="Employee documents"
        subtitle={
          documentsFor
            ? `${documentsFor.firstName} ${documentsFor.lastName} · contracts, IDs and certificates`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {documentsFor && (
          <EmployeeDocuments
            employeeId={documentsFor.id ?? documentsFor._id}
            canManage={!documentsFor.isDeleted}
          />
        )}
      </Modal>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="Edit Employee"
        subtitle="Update employee details"
      >
        {editing && (
          <EmployeeForm
            initialData={editing}
            directory={directory}
            canViewSalaries={canViewSalaries}
            onSuccess={() => setEditing(null)}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>
    </div>
  );
}
