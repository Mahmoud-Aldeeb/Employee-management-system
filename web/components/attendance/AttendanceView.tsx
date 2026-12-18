'use client';

import { CalendarIcon, DownloadIcon, ListIcon, PlusIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import Loading from '@/components/Loading';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import { isMissingEmployeeError, useAttendance } from '@/hooks/use-attendance';
import { useCorrectionApprovals, useMyCorrections } from '@/hooks/use-corrections';
import { useCompanySettings } from '@/hooks/use-company-settings';
import {
  DEFAULT_WEEKEND_DAYS,
  canCorrectDay,
  pendingDayKeys,
  suggestedType,
} from '@/lib/corrections';
import { cairoDateKey, dayKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { exportToCSV, type CsvColumn } from '@/lib/export-csv';
import type { Display } from '@/lib/i18n/display';
import type { AttendanceRecord, CorrectionType } from '@/types';
import AttendanceCalendar from './AttendanceCalendar';
import AttendanceHistory from './AttendanceHistory';
import AttendanceStats from './AttendanceStats';
import CheckInCard from './CheckInCard';
import CorrectionApprovalsList from './CorrectionApprovalsList';
import CorrectionModal from './CorrectionModal';
import CorrectionsList from './CorrectionsList';
import CorrectionTrackingModal, { type TrackedCorrection } from './CorrectionTrackingModal';

type ViewMode = 'table' | 'calendar';
type Section = 'attendance' | 'corrections' | 'approvals';

interface CorrectionRequest {
  date?: string;
  type?: CorrectionType;
}

function exportColumns({ t }: Display): CsvColumn[] {
  return [
    { label: t('history.date'), key: 'date' },
    { label: t('history.status'), key: 'status' },
    { label: t('history.checkIn'), key: 'checkIn' },
    { label: t('history.checkOut'), key: 'checkOut' },
    { label: t('history.workingHours'), key: 'workingHours' },
    { label: t('history.dayType'), key: 'dayType' },
  ];
}

const toggleClass = (active: boolean) =>
  `flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
  }`;

const tabClass = (active: boolean) =>
  `flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
  }`;

interface FooterList {
  items: unknown[];
  data?: { pages: unknown[] };
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => Promise<unknown>;
}

function ListFooter({ list }: { list: FooterList }) {
  return (
    <InfiniteScrollFooter
      itemCount={list.items.length}
      pageCount={list.data?.pages.length ?? 0}
      hasNextPage={list.hasNextPage}
      isFetchingNextPage={list.isFetchingNextPage}
      isError={list.isFetchNextPageError}
      onLoadMore={() => {
        void list.fetchNextPage();
      }}
    />
  );
}

function NoEmployeeProfile() {
  const { t } = useDisplay();

  return (
    <div className="animate-fade-in">
      <div className="mb-6 sm:mb-8">
        <h1 className="page-title">{t('attendance.title')}</h1>
        <p className="page-subtitle">{t('attendance.subtitle')}</p>
      </div>
      <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-500">
        {t('attendance.noProfile')}
      </p>
    </div>
  );
}

export default function AttendanceView() {
  const display = useDisplay();
  const { t } = display;
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [chosenSection, setChosenSection] = useState<Section>('attendance');
  const [correcting, setCorrecting] = useState<CorrectionRequest | null>(null);
  const [tracking, setTracking] = useState<TrackedCorrection | null>(null);
  const { data, isPending, isError, error } = useAttendance();
  const noEmployeeProfile = isMissingEmployeeError(error);
  // Corrections belong to an employee record, so they wait until attendance
  // confirms there is one; an account without a record asks for neither.
  const mine = useMyCorrections(Boolean(data));
  const approvals = useCorrectionApprovals(Boolean(data));
  const { data: settings } = useCompanySettings();

  useEffect(() => {
    if (isError && !noEmployeeProfile) {
      toast.error(getErrorMessage(error, t('attendance.loadFailed')));
    }
  }, [isError, noEmployeeProfile, error, t]);

  if (isPending) return <Loading fullScreen={false} />;

  if (noEmployeeProfile) return <NoEmployeeProfile />;

  if (!data) {
    return <p className="py-12 text-center text-slate-500">{t('attendance.loadFailed')}</p>;
  }

  const today = cairoDateKey();
  const history = data.data;
  const todayRecord = history.find((record) => dayKey(record.date) === today);
  const corrections = mine.items;
  const inbox = approvals.items;
  const waiting =
    approvals.firstPage?.waiting ?? inbox.filter((request) => request.waitingForMe).length;
  const pendingCount = corrections.filter((correction) => correction.status === 'PENDING').length;
  const section: Section =
    chosenSection === 'approvals' && inbox.length === 0 ? 'attendance' : chosenSection;
  const isDeleted = data.employee.isDeleted;

  const pendingDays = pendingDayKeys(corrections);
  const weekendDays = settings?.weekendDays ?? DEFAULT_WEEKEND_DAYS;
  const correctable = new Set(
    history
      .map((record) => dayKey(record.date))
      .filter(
        (key) => canCorrectDay(key, today, weekendDays) && !pendingDays.has(key),
      ),
  );

  const handleExport = () => {
    if (!exportToCSV(history, t('attendance.exportFilename'), exportColumns(display))) {
      toast.error(t('attendance.exportEmpty'));
    }
  };

  const handleCorrect = (record: AttendanceRecord) => {
    const key = dayKey(record.date);
    setCorrecting({ date: key, type: suggestedType(record, key === today) });
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{t('attendance.title')}</h1>
          <p className="page-subtitle">{t('attendance.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {!isDeleted && (
            <button
              type="button"
              onClick={() => setCorrecting({})}
              className="btn-primary flex items-center gap-2"
            >
              <PlusIcon className="size-4" /> {t('attendance.requestCorrection')}
            </button>
          )}
          {section === 'attendance' && (
            <>
              <button
                type="button"
                onClick={handleExport}
                className="btn-secondary flex items-center gap-2"
              >
                <DownloadIcon className="size-4" /> {t('attendance.exportCsv')}
              </button>
              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={toggleClass(viewMode === 'table')}
                >
                  <ListIcon className="size-3.5" /> {t('attendance.view.table')}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('calendar')}
                  className={toggleClass(viewMode === 'calendar')}
                >
                  <CalendarIcon className="size-3.5" /> {t('attendance.view.calendar')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {isDeleted ? (
        <div className="mb-8 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="text-rose-600">{t('attendance.deleted')}</p>
        </div>
      ) : (
        <div className="mb-6 sm:mb-8">
          <CheckInCard todayRecord={todayRecord} />
        </div>
      )}

      <div
        role="tablist"
        aria-label={t('attendance.sections')}
        className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 sm:w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={section === 'attendance'}
          onClick={() => setChosenSection('attendance')}
          className={tabClass(section === 'attendance')}
        >
          {t('attendance.tab.attendance')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'corrections'}
          onClick={() => setChosenSection('corrections')}
          className={tabClass(section === 'corrections')}
        >
          {t('attendance.tab.corrections')}
          {pendingCount > 0 && (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] leading-none text-white">
              {pendingCount}
            </span>
          )}
        </button>
        {inbox.length > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={section === 'approvals'}
            onClick={() => setChosenSection('approvals')}
            className={tabClass(section === 'approvals')}
          >
            {t('attendance.tab.approvals')}
            {waiting > 0 && (
              <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] leading-none text-white">
                {waiting}
              </span>
            )}
          </button>
        )}
      </div>

      {section === 'attendance' && (
        <>
          <AttendanceStats history={history} />
          {viewMode === 'calendar' ? (
            <AttendanceCalendar history={history} />
          ) : (
            <AttendanceHistory
              history={history}
              correctable={isDeleted ? undefined : correctable}
              onCorrect={handleCorrect}
            />
          )}
        </>
      )}
      {section === 'corrections' && (
        <>
          <CorrectionsList corrections={corrections} onTrack={setTracking} />
          <ListFooter list={mine} />
        </>
      )}
      {section === 'approvals' && (
        <>
          <CorrectionApprovalsList requests={inbox} onTrack={setTracking} />
          <ListFooter list={approvals} />
        </>
      )}

      <CorrectionModal
        open={correcting !== null}
        onClose={() => setCorrecting(null)}
        initialDate={correcting?.date}
        initialType={correcting?.type}
      />
      <CorrectionTrackingModal tracked={tracking} onClose={() => setTracking(null)} />
    </div>
  );
}
