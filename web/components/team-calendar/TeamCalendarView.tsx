'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useSession } from '@/hooks/use-auth';
import { useDepartments } from '@/hooks/use-company-settings';
import { useTeamCalendar } from '@/hooks/use-team-calendar';
import { getErrorMessage } from '@/lib/errors';
import { monthTitle } from '@/lib/team-calendar';
import AgendaList from './AgendaList';
import DayDetails from './DayDetails';
import MonthGrid from './MonthGrid';

const navButton =
  'flex size-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50';

export default function TeamCalendarView() {
  const [month, setMonth] = useState<string | undefined>(undefined);
  const [department, setDepartment] = useState('');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const { data: session } = useSession();
  const departments = useDepartments();
  const display = useDisplay();
  const { t } = display;
  const { data, isPending, isError, error } = useTeamCalendar(month, department);
  const isAdmin = session?.role === 'ADMIN';

  useEffect(() => {
    if (isError) {
      toast.error(getErrorMessage(error, t('teamCalendar.loadFailed')));
    }
  }, [isError, error, t]);

  if (isPending) return <Loading fullScreen={false} />;

  if (!data) {
    return (
      <p className="py-12 text-center text-slate-500">
        {t('teamCalendar.loadFailed')}
      </p>
    );
  }

  const goTo = (target: string | undefined) => {
    setMonth(target);
    setSelectedDate(null);
  };

  const detailsDay =
    data.days.find((day) => day.date === selectedDate) ?? data.days.find((day) => day.isToday);
  const stats = [
    { key: 'teamCalendar.stat.outToday', value: data.summary.outToday },
    { key: 'teamCalendar.stat.employeesOut', value: data.summary.employeesOut },
    { key: 'teamCalendar.stat.pending', value: data.summary.pendingLeaves },
  ] as const;

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{t('teamCalendar.title')}</h1>
          <p className="page-subtitle">
            {isAdmin
              ? t('teamCalendar.subtitle.admin')
              : t('teamCalendar.subtitle.employee')}
          </p>
        </div>
        {isAdmin && (
          <select
            aria-label={t('teamCalendar.filter.department')}
            value={department}
            onChange={(event) => {
              setDepartment(event.target.value);
              setSelectedDate(null);
            }}
            className="sm:w-56"
          >
            <option value="">{t('teamCalendar.filter.all')}</option>
            {departments.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-label={t('calendar.previousMonth')}
          onClick={() => goTo(data.previousMonth)}
          className={navButton}
        >
          <ChevronLeftIcon className="size-4 rtl:rotate-180" />
        </button>
        <h2 className="min-w-40 text-center text-lg font-semibold text-slate-900">
          {monthTitle(data.month, display)}
        </h2>
        <button
          type="button"
          aria-label={t('calendar.nextMonth')}
          onClick={() => goTo(data.nextMonth)}
          className={navButton}
        >
          <ChevronRightIcon className="size-4 rtl:rotate-180" />
        </button>
        <button
          type="button"
          disabled={month === undefined}
          onClick={() => goTo(undefined)}
          className="btn-secondary h-10 py-0 disabled:opacity-50"
        >
          {t('teamCalendar.today')}
        </button>
      </div>

      <dl aria-label={t('teamCalendar.summaryAria')} className="flex flex-wrap gap-3">
        {stats.map((stat) => (
          <div key={stat.key} className="rounded-xl border border-slate-200 bg-white px-4 py-2">
            <dt className="text-xs text-slate-500">{t(stat.key)}</dt>
            <dd className="text-lg font-semibold text-slate-900">{stat.value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded bg-emerald-200" />{' '}
          {t('teamCalendar.legend.approved')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded border border-dashed border-amber-400 bg-amber-100" />{' '}
          {t('teamCalendar.legend.pending')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded outline-2 outline-indigo-400" />{' '}
          {t('teamCalendar.legend.mine')}
        </span>
      </div>

      <section aria-label={t('teamCalendar.monthViewAria')} className="card hidden p-4 md:block">
        <MonthGrid days={data.days} selectedDate={selectedDate} onSelect={setSelectedDate} />
      </section>

      <div className="hidden md:block">
        <DayDetails day={detailsDay} />
      </div>

      <section aria-label={t('teamCalendar.agendaAria')} className="md:hidden">
        <AgendaList days={data.days} />
      </section>

      {!isAdmin && (
        <p className="text-xs text-slate-400">{t('teamCalendar.employeeNote')}</p>
      )}
    </div>
  );
}
