'use client';

import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isSameDay,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useState } from 'react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { dayKey } from '@/lib/dates';
import {
  formatDayNumber,
  formatMonth,
  formatNumber,
  formatWeekday,
} from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { AttendanceRecord, AttendanceStatus } from '@/types';

const STATUS_STYLES: Record<
  AttendanceStatus,
  { cell: string; badge: string; dot: string; label: MessageKey }
> = {
  PRESENT: {
    cell: 'border border-emerald-200/80 bg-emerald-50/60',
    badge: 'bg-emerald-100 text-emerald-700',
    dot: 'bg-emerald-500',
    label: 'status.PRESENT',
  },
  LATE: {
    cell: 'border border-amber-200/80 bg-amber-50/60',
    badge: 'bg-amber-100 text-amber-700',
    dot: 'bg-amber-500',
    label: 'status.LATE',
  },
  ABSENT: {
    cell: 'border border-rose-200/80 bg-rose-50/60',
    badge: 'bg-rose-100 text-rose-700',
    dot: 'bg-rose-500',
    label: 'status.ABSENT',
  },
};

/** The seven column headings, taken from the first week of the shown month. */
function weekHeadings(monthStart: Date) {
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monthStart);
    day.setDate(day.getDate() - getDay(monthStart) + index);
    return day;
  });
}

export default function AttendanceCalendar({ history }: { history: AttendanceRecord[] }) {
  const { t, locale } = useDisplay();
  const [today] = useState(() => new Date());
  const [currentMonth, setCurrentMonth] = useState(today);

  const monthStart = startOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: endOfMonth(currentMonth) });
  const startOffset = getDay(monthStart);
  const records = new Map(history.map((record) => [dayKey(record.date), record]));

  return (
    <div className="card p-4 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3 sm:mb-6">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
            <CalendarIcon className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t('calendar.title')}</h2>
            <p className="text-xs text-slate-400">{formatMonth(locale, currentMonth)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={t('calendar.previousMonth')}
            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
            className="flex size-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50"
          >
            <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            aria-label={t('calendar.nextMonth')}
            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            className="flex size-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50"
          >
            <ChevronRightIcon className="size-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      <div className="mb-2 grid grid-cols-7 gap-1 text-center">
        {weekHeadings(monthStart).map((day) => (
          <div
            key={day.toISOString()}
            className="py-2 text-[10px] font-semibold text-slate-400 ltr:tracking-wider sm:text-xs"
          >
            <span className="sm:hidden">{formatWeekday(locale, day, 'narrow')}</span>
            <span className="hidden sm:inline">{formatWeekday(locale, day, 'short')}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: startOffset }).map((_, index) => (
          <div key={`offset-${index}`} className="h-14 rounded-lg bg-slate-50/50 sm:h-20" />
        ))}

        {days.map((day) => {
          const key = format(day, 'yyyy-MM-dd');
          const record = records.get(key);
          const style = record ? STATUS_STYLES[record.status] : undefined;
          const isToday = isSameDay(day, today);

          return (
            <div
              key={key}
              title={style ? t(style.label) : undefined}
              className={`flex h-14 flex-col justify-between rounded-lg p-1.5 transition-all sm:h-20 sm:p-2 ${style?.cell ?? 'bg-slate-50 hover:bg-slate-100/70'
                } ${isToday ? 'ring-2 ring-indigo-500' : ''}`}
            >
              <span
                className={`text-xs font-semibold ${isToday ? 'font-bold text-indigo-600' : 'text-slate-700'
                  }`}
              >
                {formatDayNumber(locale, day)}
              </span>
              {record && style ? (
                <div>
                  <span
                    className={`hidden rounded px-1.5 py-0.5 text-[10px] font-medium sm:inline-block ${style.badge}`}
                  >
                    {t(style.label)}
                  </span>
                  <span className={`block size-2 rounded-full sm:hidden ${style.dot}`} />
                  {(record.workingHours ?? 0) > 0 && (
                    <p className="mt-1 hidden text-[10px] font-medium text-slate-500 sm:block">
                      {formatNumber(locale, record.workingHours ?? 0)}
                      {locale === 'ar' ? ' س' : 'h'}
                    </p>
                  )}
                </div>
              ) : (
                <span className="text-[10px] text-slate-300">—</span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 sm:hidden">
        {Object.values(STATUS_STYLES).map((style) => (
          <span key={style.label} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${style.dot}`} />
            {t(style.label)}
          </span>
        ))}
      </div>
    </div>
  );
}
