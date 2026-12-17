'use client';

import {
  AlertCircleIcon,
  CalendarRangeIcon,
  ClockIcon,
  UserXIcon,
  type LucideIcon,
} from 'lucide-react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { formatDecimal, formatNumber } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { AttendanceRecord } from '@/types';

interface Stat {
  label: MessageKey;
  value: string;
  icon: LucideIcon;
}

export default function AttendanceStats({ history }: { history: AttendanceRecord[] }) {
  const { t, locale } = useDisplay();
  const present = history.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
  const late = history.filter((r) => r.status === 'LATE').length;
  const absent = history.filter((r) => r.status === 'ABSENT').length;
  const worked = history.filter((r) => (r.workingHours ?? 0) > 0);
  const average =
    worked.length > 0
      ? formatDecimal(
          locale,
          worked.reduce((sum, r) => sum + (r.workingHours ?? 0), 0) / worked.length,
        )
      : formatNumber(locale, 0);

  const stats: Stat[] = [
    { label: 'stats.present', value: formatNumber(locale, present), icon: CalendarRangeIcon },
    { label: 'stats.late', value: formatNumber(locale, late), icon: AlertCircleIcon },
    { label: 'stats.absent', value: formatNumber(locale, absent), icon: UserXIcon },
    {
      label: 'stats.average',
      value: t('stats.hoursValue', { value: average }),
      icon: ClockIcon,
    },
  ];

  return (
    <div className="mb-6 grid grid-cols-1 gap-3 sm:mb-8 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="card card-hover group relative flex items-center gap-4 overflow-hidden p-4 sm:p-6"
        >
          <div className="absolute bottom-0 start-0 top-0 w-1 rounded-e-full bg-slate-500/70 group-hover:bg-indigo-500/70" />
          <div className="rounded-lg bg-slate-100 p-3 transition-colors duration-200 group-hover:bg-indigo-50">
            <stat.icon className="size-5 text-slate-600 transition-colors duration-200 group-hover:text-indigo-600" />
          </div>
          <div>
            <p className="text-sm text-slate-500">{t(stat.label)}</p>
            <p className="text-2xl font-medium tracking-tight text-slate-900">{stat.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
