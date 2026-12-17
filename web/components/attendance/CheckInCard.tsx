'use client';

import {
  AlertCircleIcon,
  CheckIcon,
  Loader2Icon,
  LogInIcon,
  LogOutIcon,
  MapPinIcon,
} from 'lucide-react';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useClockFlow, type ClockPhase } from '@/hooks/use-clock-flow';
import { formatClock } from '@/lib/i18n/format';
import type { Display } from '@/lib/i18n/display';
import type { AttendanceRecord } from '@/types';

function busyLabel(phase: Exclude<ClockPhase, 'idle'>, { t }: Display) {
  return phase === 'locating' ? t('clock.locating') : t('clock.submitting');
}

export default function CheckInCard({ todayRecord }: { todayRecord?: AttendanceRecord }) {
  const display = useDisplay();
  const { t, locale } = display;
  const checkedInAt = todayRecord?.checkIn ? new Date(todayRecord.checkIn) : null;
  const { run, phase, problem, locationRequired, workplaces } = useClockFlow(
    checkedInAt !== null,
    display,
  );

  if (todayRecord?.checkOut) {
    return (
      <div className="card flex items-center gap-4 p-4 sm:p-6">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckIcon className="size-5" />
        </div>
        <div>
          <h3 className="text-lg font-semibold text-slate-900">{t('clock.completed')}</h3>
          <p className="text-sm text-slate-500">{t('clock.completedBody')}</p>
        </div>
      </div>
    );
  }

  const busy = phase !== 'idle';
  const placeNames = workplaces
    .map((workplace) => workplace.name)
    .join(locale === 'ar' ? '، ' : ', ');
  const hint = !locationRequired
    ? null
    : checkedInAt
      ? t('clock.hintOut')
      : t('clock.hintIn', { places: placeNames });

  return (
    <div className="card p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-slate-500">
            {checkedInAt ? t('clock.checkedIn') : t('clock.notCheckedIn')}
          </p>
          <p className="text-lg font-medium text-slate-900">
            {checkedInAt
              ? t('clock.since', { time: formatClock(locale, checkedInAt) })
              : t('clock.startDay')}
          </p>
          {hint && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <MapPinIcon className="size-3.5 shrink-0" /> {hint}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={run}
          disabled={busy}
          aria-busy={busy}
          className={`flex w-full items-center justify-center gap-3 rounded-xl px-6 py-3.5 text-white shadow-md transition-all active:scale-[0.98] disabled:opacity-50 sm:w-auto ${checkedInAt
              ? 'bg-linear-to-br from-slate-700 to-slate-900'
              : 'bg-linear-to-br from-indigo-600 to-indigo-700'
            }`}
        >
          {busy ? (
            <Loader2Icon className="size-5 animate-spin" />
          ) : checkedInAt ? (
            <LogOutIcon className="size-5" />
          ) : (
            <LogInIcon className="size-5" />
          )}
          <span className="font-medium">
            {phase === 'idle'
              ? checkedInAt
                ? t('clock.out')
                : t('clock.in')
              : busyLabel(phase, display)}
          </span>
        </button>
      </div>

      {problem && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
        >
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-medium">{problem.title}</p>
            <p className="mt-0.5 text-amber-700">{problem.detail}</p>
          </div>
        </div>
      )}
    </div>
  );
}
