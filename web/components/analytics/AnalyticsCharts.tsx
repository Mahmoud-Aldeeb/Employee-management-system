'use client';

import { parseISO } from 'date-fns';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { COLORS, LEAVE_STATUS_COLORS, LEAVE_TYPE_COLORS } from '@/lib/chart-colors';
import { leaveTypeLabel } from '@/lib/constants';
import { formatDayMonth } from '@/lib/i18n/format';
import type { AnalyticsData, LeaveType } from '@/types';

const LEAVE_TYPES: LeaveType[] = ['SICK', 'CASUAL', 'ANNUAL'];

const isLeaveType = (value: string): value is LeaveType =>
  LEAVE_TYPES.some((type) => type === value);

const tick = { fontSize: 11, fill: '#94a3b8' };
const legendStyle = { fontSize: 12, color: '#64748b' };
const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: '1px solid #e2e8f0',
    boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
    fontSize: 13,
  },
  labelStyle: { fontWeight: 600, color: '#334155' },
};

export function AttendanceChart({ data }: { data: AnalyticsData['monthlyAttendance'] }) {
  const { locale, t } = useDisplay();
  const chartData = data.map((row) => ({
    ...row,
    displayDate: formatDayMonth(locale, parseISO(row.date)),
  }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="attendanceGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={COLORS.indigo} stopOpacity={0.15} />
            <stop offset="95%" stopColor={COLORS.indigo} stopOpacity={0} />
          </linearGradient>
          <linearGradient id="lateGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={COLORS.amber} stopOpacity={0.15} />
            <stop offset="95%" stopColor={COLORS.amber} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
        <XAxis
          dataKey="displayDate"
          tick={tick}
          axisLine={false}
          tickLine={false}
          interval="preserveStartEnd"
          minTickGap={24}
        />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={32} allowDecimals={false} />
        <Tooltip {...tooltipStyle} />
        <Legend wrapperStyle={legendStyle} />
        <Area
          type="monotone"
          dataKey="count"
          name={t('analytics.series.present')}
          stroke={COLORS.indigo}
          strokeWidth={2}
          fill="url(#attendanceGradient)"
          dot={false}
          activeDot={{ r: 5, fill: COLORS.indigo }}
        />
        <Area
          type="monotone"
          dataKey="lateCount"
          name={t('analytics.series.late')}
          stroke={COLORS.amber}
          strokeWidth={2}
          fill="url(#lateGradient)"
          dot={false}
          activeDot={{ r: 5, fill: COLORS.amber }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function LeaveStatusChart({ stats }: { stats: AnalyticsData['leaveStats'] }) {
  const { t } = useDisplay();
  const data = [
    { name: t('analytics.status.approved'), value: stats.APPROVED, fill: LEAVE_STATUS_COLORS.APPROVED },
    { name: t('analytics.status.rejected'), value: stats.REJECTED, fill: LEAVE_STATUS_COLORS.REJECTED },
    { name: t('analytics.status.pending'), value: stats.PENDING, fill: LEAVE_STATUS_COLORS.PENDING },
    { name: t('analytics.status.cancelled'), value: stats.CANCELLED, fill: LEAVE_STATUS_COLORS.CANCELLED },
  ].filter((entry) => entry.value > 0);

  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          cx="50%"
          cy="45%"
          innerRadius="55%"
          outerRadius="80%"
          paddingAngle={4}
        />
        <Tooltip {...tooltipStyle} />
        <Legend wrapperStyle={legendStyle} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function WeeklyHoursChart({ data }: { data: AnalyticsData['weeklyHours'] }) {
  const { t } = useDisplay();
  const chartData = data.map((row) => ({
    ...row,
    label: t('analytics.week', { week: row.week.replace(/^Wk\s*/, '') }),
  }));

  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={chartData} barSize={32} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={32} domain={[0, 'auto']} />
        <Tooltip {...tooltipStyle} cursor={{ fill: '#f8fafc' }} />
        <Bar
          dataKey="avgHours"
          name={t('analytics.series.hours')}
          fill={COLORS.violet}
          radius={[6, 6, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LeaveTypeChart({ data }: { data: AnalyticsData['leaveTypeBreakdown'] }) {
  const display = useDisplay();
  const { t } = display;
  const chartData = data.map((entry) => ({
    ...entry,
    label: isLeaveType(entry.type) ? leaveTypeLabel(entry.type, display) : entry.type,
    fill: LEAVE_TYPE_COLORS[entry.type] ?? COLORS.indigo,
  }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={chartData} barSize={48} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} />
        <YAxis tick={tick} axisLine={false} tickLine={false} width={32} allowDecimals={false} />
        <Tooltip {...tooltipStyle} cursor={{ fill: '#f8fafc' }} />
        <Bar
          dataKey="count"
          name={t('analytics.series.applications')}
          radius={[8, 8, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
