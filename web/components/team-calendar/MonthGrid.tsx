'use client';

import { useDisplay } from '@/components/i18n/LocaleProvider';
import { dayFromKey } from '@/lib/dates';
import { formatDayNumber, formatWeekday } from '@/lib/i18n/format';
import { dayTitle } from '@/lib/team-calendar';
import type { TeamCalendarDay } from '@/types';
import LeaveChip from './LeaveChip';

const MAX_CHIPS = 2;

/** One week of days, so the headings follow the language's own weekday names. */
const WEEK = Array.from({ length: 7 }, (_, index) => new Date(2024, 0, 7 + index));

interface MonthGridProps {
  days: TeamCalendarDay[];
  selectedDate: string | null;
  onSelect: (date: string) => void;
}

export default function MonthGrid({ days, selectedDate, onSelect }: MonthGridProps) {
  const display = useDisplay();
  const { locale, t } = display;
  const offset = dayFromKey(days[0].date).getDay();

  const cellLabel = (day: TeamCalendarDay) => {
    const count =
      day.entries.length === 0
        ? t('teamCalendar.cell.nobody')
        : t('teamCalendar.cell.count', { count: day.entries.length });

    return t('teamCalendar.cell.label', {
      day: dayTitle(day.date, display),
      today: day.isToday ? t('teamCalendar.todaySuffix') : '',
      holiday: day.isHoliday ? t('teamCalendar.publicHoliday') : '',
      count,
    });
  };

  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-1 text-center">
        {WEEK.map((weekday) => (
          <div
            key={weekday.getDay()}
            className="py-2 text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            {formatWeekday(locale, weekday, 'short')}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: offset }).map((_, index) => (
          <div key={`offset-${index}`} />
        ))}

        {days.map((day) => {
          const extra = day.entries.length - MAX_CHIPS;
          const selected = selectedDate === day.date;

          return (
            <button
              key={day.date}
              type="button"
              aria-label={cellLabel(day)}
              aria-pressed={selected}
              onClick={() => onSelect(day.date)}
              className={`flex min-h-24 flex-col gap-1 rounded-lg border p-1.5 text-start transition-colors ${day.isWeekend ? 'bg-slate-50 text-slate-400' : day.isHoliday ? 'bg-rose-50/50' : 'bg-white hover:bg-slate-50'
                } ${selected ? 'border-indigo-500 ring-2 ring-indigo-500/30' : 'border-slate-200'}`}
            >
              <span
                className={`flex size-6 items-center justify-center rounded-full text-xs font-medium ${day.isToday ? 'bg-indigo-600 text-white' : ''
                  }`}
              >
                {formatDayNumber(locale, dayFromKey(day.date))}
              </span>
              {day.isHoliday && (
                <span className="rounded bg-rose-100 px-1 py-0.5 text-[10px] font-medium text-rose-700">
                  {t('teamCalendar.holiday')}
                </span>
              )}
              {day.entries.slice(0, MAX_CHIPS).map((entry) => (
                <LeaveChip key={entry.leaveId} entry={entry} />
              ))}
              {extra > 0 && (
                <span className="text-[11px] text-slate-500">
                  {t('teamCalendar.moreChips', { count: extra })}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
