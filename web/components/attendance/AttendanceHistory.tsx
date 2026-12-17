'use client';

import { useDisplay } from '@/components/i18n/LocaleProvider';
import { getDayTypeDisplay, getWorkingHoursDisplay } from '@/lib/attendance';
import { dayFromKey, dayKey } from '@/lib/dates';
import type { Display } from '@/lib/i18n/display';
import { formatClock, formatDayLabel } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import { describeLocationProof } from '@/lib/location-proof';
import type { AttendanceRecord, AttendanceStatus, LocationFlag } from '@/types';

const STATUS_BADGE = {
  PRESENT: 'badge-success',
  LATE: 'badge-warning',
  ABSENT: 'badge-danger',
} as const;

const STATUS_KEY: Record<AttendanceStatus, MessageKey> = {
  PRESENT: 'status.badge.PRESENT',
  LATE: 'status.badge.LATE',
  ABSENT: 'status.badge.ABSENT',
};

const LOCATION_FLAG_KEY: Record<LocationFlag, MessageKey> = {
  IMPOSSIBLE_JUMP: 'history.flag.IMPOSSIBLE_JUMP',
  SUSPICIOUS_ACCURACY: 'history.flag.SUSPICIOUS_ACCURACY',
  FUTURE_TIMESTAMP: 'history.flag.FUTURE_TIMESTAMP',
};

function timeLabel(value: string | null, display: Display) {
  return value ? formatClock(display.locale, new Date(value)) : '-';
}

function LocationCell({ record }: { record: AttendanceRecord }) {
  const display = useDisplay();
  const { t } = display;
  const checkIn = describeLocationProof(record.checkInLocation, display);
  const checkOut = describeLocationProof(record.checkOutLocation, display);

  if (!checkIn && !checkOut) return <>-</>;

  return (
    <div className="space-y-0.5 text-xs">
      {checkIn && <p className="text-slate-600">{t('history.in', { value: checkIn })}</p>}
      {checkOut && (
        <p className={record.checkOutLocation?.status === 'INSIDE' ? 'text-slate-600' : 'text-amber-600'}>
          {t('history.out', { value: checkOut })}
        </p>
      )}
    </div>
  );
}

interface AttendanceHistoryProps {
  history: AttendanceRecord[];
  correctable?: ReadonlySet<string>;
  onCorrect?: (record: AttendanceRecord) => void;
}

export default function AttendanceHistory({
  history,
  correctable,
  onCorrect,
}: AttendanceHistoryProps) {
  const display = useDisplay();
  const { t, locale } = display;

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
        <h3 className="font-semibold text-slate-900">{t('history.title')}</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="table-modern">
          <thead>
            <tr>
              <th>{t('history.date')}</th>
              <th>{t('history.checkIn')}</th>
              <th>{t('history.checkOut')}</th>
              <th className="hidden md:table-cell">{t('history.workingHours')}</th>
              <th className="hidden md:table-cell">{t('history.dayType')}</th>
              <th className="hidden lg:table-cell">{t('history.location')}</th>
              <th>{t('history.status')}</th>
              <th>
                <span className="sr-only">{t('history.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {history.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-400">
                  {t('history.empty')}
                </td>
              </tr>
            ) : (
              history.map((record) => {
                const dayType = getDayTypeDisplay(record, display);
                const day = formatDayLabel(locale, dayFromKey(record.date));
                return (
                  <tr key={record._id}>
                    <td className="whitespace-nowrap font-medium text-slate-900">{day}</td>
                    <td className="whitespace-nowrap text-slate-600">
                      {timeLabel(record.checkIn, display)}
                    </td>
                    <td className="whitespace-nowrap text-slate-600">
                      {timeLabel(record.checkOut, display)}
                    </td>
                    <td className="hidden font-medium text-slate-600 md:table-cell">
                      {getWorkingHoursDisplay(record, display)}
                    </td>
                    <td className="hidden md:table-cell">
                      {dayType ? (
                        <span className={`badge ${dayType.className}`}>{dayType.label}</span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="hidden lg:table-cell">
                      <LocationCell record={record} />
                    </td>
                    <td>
                      <span className={`badge ${STATUS_BADGE[record.status]}`}>
                        {t(STATUS_KEY[record.status])}
                      </span>
                      {(record.autoClosed || record.corrected || record.locationFlag) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {record.autoClosed && (
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                              {t('history.autoClosed')}
                            </span>
                          )}
                          {record.corrected && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                              {t('history.corrected')}
                            </span>
                          )}
                          {record.locationFlag && (
                            <span
                              title={t(LOCATION_FLAG_KEY[record.locationFlag])}
                              className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700"
                            >
                              {t('history.locationFlagged')}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="text-end">
                      {onCorrect && correctable?.has(dayKey(record.date)) && (
                        <button
                          type="button"
                          onClick={() => onCorrect(record)}
                          aria-label={t('history.correctFor', { day })}
                          className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                        >
                          {t('history.correct')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
