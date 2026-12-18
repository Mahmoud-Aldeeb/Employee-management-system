'use client';

import { CalendarCheckIcon, FileTextIcon, UsersIcon, WalletIcon } from 'lucide-react';
import { useCurrency } from '@/components/CurrencyProvider';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import DepartmentBars from '@/components/ui/DepartmentBars';
import StatCard from '@/components/ui/StatCard';
import { COLORS } from '@/lib/chart-colors';
import { formatMoney } from '@/lib/format';
import type { AdminDashboardData } from '@/types';
import AttendanceTrend from './AttendanceTrend';
import DashboardSection from './DashboardSection';
import PendingApprovals from './PendingApprovals';
import WhosOut from './WhosOut';

export default function AdminDashboard({ data }: { data: AdminDashboardData }) {
  const currency = useCurrency();
  const { t } = useDisplay();

  return (
    <div className="animate-fade-in space-y-6 sm:space-y-8">
      <div className="page-header mb-0">
        <h1 className="page-title">{t('dashboard.adminTitle')}</h1>
        <p className="page-subtitle">{t('dashboard.adminSubtitle')}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        <StatCard
          icon={UsersIcon}
          label={t('dashboard.stat.employees')}
          value={data.totalEmployees}
          hint={t('dashboard.stat.employeesHint', {
            count: data.newHiresThisMonth,
          })}
          color={COLORS.indigo}
        />
        <StatCard
          icon={CalendarCheckIcon}
          label={t('dashboard.stat.attendance')}
          value={data.todayAttendance}
          hint={t('dashboard.stat.attendanceHint', {
            rate: data.attendanceRate,
            absent: data.absentToday,
          })}
          color={COLORS.emerald}
        />
        <StatCard
          icon={FileTextIcon}
          label={t('dashboard.stat.pendingLeaves')}
          value={data.pendingLeaves}
          hint={t('dashboard.stat.pendingLeavesHint')}
          color={COLORS.amber}
        />
        {data.monthlyPayroll !== null && (
          <StatCard
            icon={WalletIcon}
            label={t('dashboard.stat.payroll')}
            value={formatMoney(data.monthlyPayroll, currency)}
            hint={t('dashboard.stat.payrollHint')}
            color={COLORS.violet}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <PendingApprovals
          items={data.pendingRequests}
          total={data.pendingLeaves}
          className="lg:col-span-2"
        />
        <WhosOut items={data.whosOut} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DashboardSection
          id="attendance-trend"
          title={t('dashboard.trendTitle')}
          description={t('dashboard.trendDescription', {
            count: data.lateToday,
          })}
        >
          <AttendanceTrend days={data.attendanceTrend} />
        </DashboardSection>
        <DashboardSection
          id="headcount"
          title={t('dashboard.headcountTitle')}
          description={t('dashboard.headcountDescription', {
            count: data.totalDepartments,
          })}
        >
          {data.departments.length === 0 ? (
            <p className="py-6 text-center text-slate-400">
              {t('dashboard.headcountEmpty')}
            </p>
          ) : (
            <DepartmentBars items={data.departments} />
          )}
        </DashboardSection>
      </div>
    </div>
  );
}
