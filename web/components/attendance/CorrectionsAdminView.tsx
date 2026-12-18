'use client';

import { CheckIcon, Loader2Icon, SearchIcon, XIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import RejectReasonModal from '@/components/leave/RejectReasonModal';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import {
  useAllCorrections,
  useDecideCorrection,
} from '@/hooks/use-corrections';
import { useDebounce } from '@/hooks/use-debounce';
import { LEAVE_STATUS_BADGE, statusDetail } from '@/lib/approvals';
import { correctionTypeLabel, describeProposal } from '@/lib/corrections';
import { dayFromKey } from '@/lib/dates';
import { getErrorMessage } from '@/lib/errors';
import { formatDayLabel } from '@/lib/i18n/format';
import type { MessageKey } from '@/lib/i18n/messages';
import type { TranslateVars } from '@/lib/i18n/translate';
import type { CorrectionOverview, LeaveStatus } from '@/types';
import CorrectionTrackingModal, { type TrackedCorrection } from './CorrectionTrackingModal';

const STATUS_KEY: Record<LeaveStatus, MessageKey> = {
  APPROVED: 'status.badge.APPROVED',
  REJECTED: 'status.badge.REJECTED',
  PENDING: 'status.badge.PENDING',
  CANCELLED: 'status.badge.CANCELLED',
};

const WAITING_OPTIONS: { days: number; key: MessageKey; vars?: TranslateVars }[] = [
  { days: 0, key: 'correctionsAdmin.waiting.any' },
  { days: 2, key: 'correctionsAdmin.waiting.days', vars: { count: 2 } },
  { days: 3, key: 'correctionsAdmin.waiting.days', vars: { count: 3 } },
  { days: 7, key: 'correctionsAdmin.waiting.week' },
  { days: 14, key: 'correctionsAdmin.waiting.twoWeeks' },
];

export default function CorrectionsAdminView() {
  const display = useDisplay();
  const { locale, t } = display;
  const [status, setStatus] = useState<LeaveStatus | ''>('');
  const [search, setSearch] = useState('');
  const [waitingDays, setWaitingDays] = useState(0);
  const [tracking, setTracking] = useState<TrackedCorrection | null>(null);
  const [rejecting, setRejecting] = useState<CorrectionOverview | null>(null);
  const debouncedSearch = useDebounce(search, 400);
  const list = useAllCorrections({
    status,
    search: debouncedSearch,
    waitingDays,
  });
  const decide = useDecideCorrection();
  const failed = list.isError && !list.data;
  const processingId = decide.isPending ? decide.variables?.id : undefined;

  const approve = async (correction: CorrectionOverview) => {
    try {
      await decide.mutateAsync({ id: correction.id, status: 'APPROVED' });
      toast.success(t('correctionsAdmin.approved'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const reject = async (note: string) => {
    if (!rejecting) return false;

    try {
      await decide.mutateAsync({
        id: rejecting.id,
        status: 'REJECTED',
        note,
      });
      toast.success(t('correctionsAdmin.rejected'));
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error));
      return false;
    }
  };

  useEffect(() => {
    if (failed) toast.error(getErrorMessage(list.error, t('correctionsAdmin.loadFailed')));
  }, [failed, list.error, t]);

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{t('correctionsAdmin.title')}</h1>
          <p className="page-subtitle">{t('correctionsAdmin.subtitle')}</p>
        </div>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <SearchIcon className="absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label={t('correctionsAdmin.search')}
            placeholder={t('correctionsAdmin.searchPlaceholder')}
            className="ps-10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <select
          aria-label={t('correctionsAdmin.filterStatus')}
          value={status}
          onChange={(event) => setStatus(event.target.value as LeaveStatus | '')}
          className="sm:w-48"
        >
          <option value="">{t('correctionsAdmin.allStatuses')}</option>
          <option value="PENDING">{t('correctionsAdmin.statusPending')}</option>
          <option value="APPROVED">{t('correctionsAdmin.statusApproved')}</option>
          <option value="REJECTED">{t('correctionsAdmin.statusRejected')}</option>
        </select>
        <select
          aria-label={t('correctionsAdmin.filterWaiting')}
          value={waitingDays}
          onChange={(event) => setWaitingDays(Number(event.target.value))}
          className="sm:w-56"
        >
          {WAITING_OPTIONS.map((option) => (
            <option key={option.days} value={option.days}>
              {t(option.key, option.vars)}
            </option>
          ))}
        </select>
      </div>

      {list.isPending ? (
        <Loading fullScreen={false} />
      ) : failed ? (
        <p className="py-12 text-center text-slate-500">
          {t('correctionsAdmin.loadFailed')}
        </p>
      ) : (
        <div
          aria-busy={list.isPlaceholderData}
          className={`card overflow-hidden transition-opacity ${list.isPlaceholderData ? 'opacity-60' : ''}`}
        >
          <div className="overflow-x-auto">
            <table className="table-modern">
              <thead>
                <tr>
                  <th>{t('correctionsAdmin.employee')}</th>
                  <th>{t('correctionsAdmin.day')}</th>
                  <th className="hidden md:table-cell">{t('correctionsAdmin.whatHappened')}</th>
                  <th className="hidden md:table-cell">{t('correctionsAdmin.requested')}</th>
                  <th>{t('correctionsAdmin.status')}</th>
                  <th className="text-end">
                    <span className="sr-only">{t('correctionsAdmin.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400">
                      {t('correctionsAdmin.empty')}
                    </td>
                  </tr>
                ) : (
                  list.items.map((correction) => {
                    const name = correction.employee?.name ?? t('correctionsAdmin.unknownEmployee');
                    const detail = statusDetail(correction, display);

                    return (
                      <tr key={correction.id}>
                        <td>
                          <p className="whitespace-nowrap text-slate-900">{name}</p>
                          {correction.employee?.department && (
                            <p className="text-xs text-slate-400">{correction.employee.department}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap text-xs text-slate-500">
                          {formatDayLabel(locale, dayFromKey(correction.date))}
                        </td>
                        <td className="hidden text-slate-600 md:table-cell">
                          {correctionTypeLabel(correction.type, display)}
                        </td>
                        <td className="hidden whitespace-nowrap text-xs text-slate-500 md:table-cell">
                          {describeProposal(correction, display)}
                        </td>
                        <td>
                          <span className={`badge ${LEAVE_STATUS_BADGE[correction.status]}`}>
                            {t(STATUS_KEY[correction.status])}
                          </span>
                          {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-2">
                            {correction.status === 'PENDING' && (
                              <>
                                <button
                                  type="button"
                                  aria-label={t('correctionsAdmin.approveFor', { name })}
                                  disabled={processingId !== undefined}
                                  onClick={() => approve(correction)}
                                  className="flex size-9 items-center justify-center rounded-md bg-emerald-50 text-emerald-600 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                                >
                                  {processingId === correction.id ? (
                                    <Loader2Icon className="size-4 animate-spin" />
                                  ) : (
                                    <CheckIcon className="size-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  aria-label={t('correctionsAdmin.rejectFor', { name })}
                                  disabled={processingId !== undefined}
                                  onClick={() => setRejecting(correction)}
                                  className="flex size-9 items-center justify-center rounded-md bg-rose-50 text-rose-600 transition-colors hover:bg-rose-100 disabled:opacity-50"
                                >
                                  <XIcon className="size-4" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => setTracking({ correction, employeeName: name })}
                              className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-indigo-200 hover:text-indigo-600"
                            >
                              {t('correctionsAdmin.track')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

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

      <CorrectionTrackingModal tracked={tracking} onClose={() => setTracking(null)} />
      <RejectReasonModal
        open={rejecting !== null}
        subtitle={
          rejecting
            ? `${rejecting.employee?.name ?? t('correctionsAdmin.unknownEmployee')} · ${correctionTypeLabel(rejecting.type, display)} · ${formatDayLabel(locale, dayFromKey(rejecting.date))}`
            : undefined
        }
        pending={decide.isPending}
        onSubmit={reject}
        onClose={() => setRejecting(null)}
      />
    </div>
  );
}
