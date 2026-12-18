'use client';

import {
  AlertCircleIcon,
  CalendarCheckIcon,
  FileTextIcon,
  UserXIcon,
} from 'lucide-react';
import Link from '@/components/i18n/LocaleLink';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import CheckInCard from '@/components/attendance/CheckInCard';
import SalaryBreakdown from '@/components/salary/SalaryBreakdown';
import StatCard from '@/components/ui/StatCard';
import { COLORS } from '@/lib/chart-colors';
import type { EmployeeDashboardData } from '@/types';
import LatestPayslipCard from './LatestPayslipCard';
import LeaveBalanceCard from '@/components/leave/LeaveBalanceCard';

export default function EmployeeDashboard({ data }: { data: EmployeeDashboardData }) {
  const { employee } = data;
  const { t } = useDisplay();

  return (
    <div className="animate-fade-in space-y-6 sm:space-y-8">
      <div className="page-header mb-0">
        <h1 className="page-title">
          {t('dashboard.employeeWelcome', { name: employee.firstName })}
        </h1>
        <p className="page-subtitle">
          {employee.position} - {employee.department || t('dashboard.noDepartment')}
        </p>
      </div>

      {employee.isDeleted ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-rose-600">
          {t('dashboard.deactivated')}
        </div>
      ) : (
        <CheckInCard todayRecord={data.todayRecord ?? undefined} />
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          icon={CalendarCheckIcon}
          label={t('dashboard.stat.daysPresent')}
          value={data.currentMonthAttendance}
          hint={t('dashboard.stat.thisMonth')}
          color={COLORS.indigo}
        />
        <StatCard
          icon={AlertCircleIcon}
          label={t('dashboard.stat.lateArrivals')}
          value={data.lateThisMonth}
          hint={t('dashboard.stat.thisMonth')}
          color={COLORS.amber}
        />
        <StatCard
          icon={UserXIcon}
          label={t('dashboard.stat.daysAbsent')}
          value={data.absentThisMonth}
          hint={t('dashboard.stat.thisMonth')}
          color={COLORS.rose}
        />
        <StatCard
          icon={FileTextIcon}
          label={t('dashboard.stat.pendingLeaves')}
          value={data.pendingLeaves}
          hint={t('dashboard.stat.awaitingApproval')}
          color={COLORS.emerald}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        <SalaryBreakdown salary={data.salary} />
        <LeaveBalanceCard balance={data.leaveBalance} upcoming={data.upcomingLeave} />
        <LatestPayslipCard payslip={data.latestPayslip} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link href="/leave" className="btn-primary text-center">
          {t('dashboard.applyLeave')}
        </Link>
        <Link href="/payslips" className="btn-secondary text-center">
          {t('dashboard.viewPayslips')}
        </Link>
      </div>
    </div>
  );
}
