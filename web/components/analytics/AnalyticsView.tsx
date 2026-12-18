'use client';

import { CalendarCheckIcon, ClockIcon, TrendingUpIcon, UsersIcon } from 'lucide-react';
import { useEffect } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import DepartmentBars from '@/components/ui/DepartmentBars';
import StatCard from '@/components/ui/StatCard';
import { useAnalytics } from '@/hooks/use-analytics';
import { COLORS } from '@/lib/chart-colors';
import { getErrorMessage } from '@/lib/errors';
import { formatDecimal } from '@/lib/i18n/format';
import {
  AttendanceChart,
  LeaveStatusChart,
  LeaveTypeChart,
  WeeklyHoursChart,
} from './AnalyticsCharts';
import ChartCard from './ChartCard';

export default function AnalyticsView() {
  const { locale, t } = useDisplay();
  const { data, isPending, isError, error } = useAnalytics();

  useEffect(() => {
    if (isError) toast.error(getErrorMessage(error, t('analytics.loadFailed')));
  }, [isError, error, t]);

  if (isPending) return <Loading fullScreen={false} />;

  if (!data) {
    return (
      <p className="py-12 text-center text-slate-500">
        {t('analytics.loadFailedBody')}
      </p>
    );
  }

  const {
    monthlyAttendance,
    leaveStats,
    weeklyHours,
    departmentAttendance,
    leaveTypeBreakdown,
    summary,
  } = data;

  const totalLeaves =
    leaveStats.APPROVED + leaveStats.REJECTED + leaveStats.PENDING + leaveStats.CANCELLED;
  const averageHours =
    weeklyHours.length > 0
      ? weeklyHours.reduce((sum, week) => sum + week.avgHours, 0) / weeklyHours.length
      : null;

  return (
    <div className="animate-fade-in space-y-6 sm:space-y-8">
      <div className="page-header mb-0">
        <h1 className="page-title">{t('analytics.title')}</h1>
        <p className="page-subtitle">{t('analytics.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <StatCard
          icon={UsersIcon}
          label={t('analytics.stat.active')}
          value={summary.totalActiveEmployees}
          hint={t('analytics.stat.activeHint')}
          color={COLORS.indigo}
        />
        <StatCard
          icon={CalendarCheckIcon}
          label={t('analytics.stat.attendance')}
          value={summary.todayAttendanceCount}
          hint={t('analytics.stat.attendanceHint', { rate: summary.attendanceRate })}
          color={COLORS.emerald}
        />
        <StatCard
          icon={ClockIcon}
          label={t('analytics.stat.hours')}
          value={
            averageHours === null
              ? t('analytics.stat.noHours')
              : t('analytics.stat.hoursValue', { hours: formatDecimal(locale, averageHours) })
          }
          hint={t('analytics.stat.hoursHint')}
          color={COLORS.violet}
        />
        <StatCard
          icon={TrendingUpIcon}
          label={t('analytics.stat.leaves')}
          value={totalLeaves}
          hint={t('analytics.stat.leavesHint', { count: leaveStats.APPROVED })}
          color={COLORS.amber}
        />
      </div>

      <ChartCard
        title={t('analytics.attendance.title')}
        description={t('analytics.attendance.description')}
        empty={monthlyAttendance.length === 0}
        emptyText={t('analytics.empty')}
      >
        <AttendanceChart data={monthlyAttendance} />
      </ChartCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          title={t('analytics.leaveStatus.title')}
          description={t('analytics.leaveStatus.description')}
          empty={totalLeaves === 0}
          emptyText={t('analytics.emptyLeave')}
        >
          <LeaveStatusChart stats={leaveStats} />
        </ChartCard>

        <ChartCard
          title={t('analytics.hours.title')}
          description={t('analytics.hours.description')}
          empty={weeklyHours.length === 0}
          emptyText={t('analytics.empty')}
        >
          <WeeklyHoursChart data={weeklyHours} />
        </ChartCard>
      </div>

      <ChartCard
        title={t('analytics.departments.title')}
        description={t('analytics.departments.description')}
        empty={departmentAttendance.length === 0}
        emptyText={t('analytics.empty')}
      >
        <DepartmentBars items={departmentAttendance} />
      </ChartCard>

      <ChartCard
        title={t('analytics.leaveTypes.title')}
        description={t('analytics.leaveTypes.description')}
        empty={leaveTypeBreakdown.length === 0}
        emptyText={t('analytics.emptyLeave')}
      >
        <LeaveTypeChart data={leaveTypeBreakdown} />
      </ChartCard>
    </div>
  );
}
