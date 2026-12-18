'use client';

import { useDisplay } from '@/components/i18n/LocaleProvider';
import { dayFromKey } from '@/lib/dates';
import { formatDayMonth, formatWeekday } from '@/lib/i18n/format';
import type { AttendanceTrendDay } from '@/types';

export default function AttendanceTrend({ days }: { days: AttendanceTrendDay[] }) {
  const { locale, t } = useDisplay();
  const max = Math.max(...days.map((day) => day.checkedIn), 1);

  return (
    <div>
      <ul aria-label={t('dashboard.trendAria')} className="flex items-end justify-between gap-2">
        {days.map((day) => {
          const onTime = day.checkedIn - day.late;
          const date = dayFromKey(day.date);

          return (
            <li
              key={day.date}
              title={t('dashboard.trendDay', {
                day: `${formatWeekday(locale, date, 'short')} ${formatDayMonth(locale, date)}`,
                checkedIn: day.checkedIn,
                late: day.late,
              })}
              className="flex flex-1 flex-col items-center gap-2"
            >
              <span className="text-xs font-medium text-slate-600">{day.checkedIn}</span>
              <div className="flex h-28 w-full max-w-10 flex-col justify-end overflow-hidden rounded-md bg-slate-100">
                <div className="bg-amber-400" style={{ height: `${(day.late / max) * 100}%` }} />
                <div className="bg-indigo-500" style={{ height: `${(onTime / max) * 100}%` }} />
              </div>
              <span className="text-[11px] text-slate-400">
                {formatWeekday(locale, date, 'short')}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-indigo-500" /> {t('dashboard.onTime')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-amber-400" /> {t('dashboard.late')}
        </span>
      </div>
    </div>
  );
}
