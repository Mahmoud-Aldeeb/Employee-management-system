'use client';

import { Loader2Icon, MailIcon, RefreshCwIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { useSendTestEmail, useSystemStatus } from '@/hooks/use-system-status';
import { getErrorMessage } from '@/lib/errors';
import type { MessageKey } from '@/lib/i18n/messages';
import type { SystemStatusLevel, SystemStatusRow } from '@/types';

const DOT: Record<SystemStatusLevel, string> = {
  ok: 'bg-emerald-500',
  warning: 'bg-amber-500',
  problem: 'bg-rose-500',
  unknown: 'bg-slate-300',
};

const LEVEL_LABEL: Record<SystemStatusLevel, string> = {
  ok: 'status.level.ok',
  warning: 'status.level.warning',
  problem: 'status.level.problem',
  unknown: 'status.level.unknown',
};

const JOB_KEYS = [
  'absence-marking-cron',
  'attendance-reminder-cron',
  'demo-reset',
] as const;

/** The sentence a row says, in the language of the page. */
function sentence(row: SystemStatusRow): MessageKey {
  const subject = JOB_KEYS.includes(row.key as (typeof JOB_KEYS)[number])
    ? 'job'
    : row.key;
  return `status.${subject}.${row.code}` as MessageKey;
}

function title(row: SystemStatusRow): MessageKey {
  return `status.row.${row.key}` as MessageKey;
}

function Row({ row }: { row: SystemStatusRow }) {
  const { t } = useDisplay();
  return (
    <li className="flex items-start gap-3 border-b border-slate-100 py-3 last:border-0">
      <span
        aria-hidden="true"
        className={`mt-1.5 size-2.5 shrink-0 rounded-full ${DOT[row.level]}`}
      />
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">
          {t(title(row))}
          <span className="ms-2 text-xs font-normal text-slate-400">
            {t(LEVEL_LABEL[row.level] as 'status.level.ok')}
          </span>
        </p>
        <p className="text-sm text-slate-500">
          {t(sentence(row), row.values as Record<string, string>)}
        </p>
      </div>
    </li>
  );
}

export default function SystemStatusSection() {
  const { t, locale } = useDisplay();
  const { data, isPending, isError, error, refetch, isFetching } = useSystemStatus();
  const sendTest = useSendTestEmail();
  const [result, setResult] = useState<string | null>(null);

  const sendTestEmail = async () => {
    setResult(null);
    try {
      const answer = await sendTest.mutateAsync();
      setResult(
        answer.sent
          ? t('status.test.sent')
          : t('status.test.failed', { reason: answer.error ?? '' }),
      );
    } catch (problem) {
      toast.error(getErrorMessage(problem, t('status.loadFailed')));
    }
  };

  return (
    <section className="card p-4 sm:p-6" aria-labelledby="system-status-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 id="system-status-title" className="text-base font-medium text-slate-900">
            {t('status.title')}
          </h2>
          <p className="mt-1 text-sm text-slate-500">{t('status.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
        >
          {isFetching ? (
            <Loader2Icon className="size-3.5 animate-spin" />
          ) : (
            <RefreshCwIcon className="size-3.5" />
          )}
          {t('status.refresh')}
        </button>
      </div>

      {isPending ? (
        <p className="py-6 text-center text-sm text-slate-400">{t('status.loading')}</p>
      ) : isError ? (
        <p className="py-6 text-center text-sm text-rose-600">
          {getErrorMessage(error, t('status.loadFailed'))}
        </p>
      ) : (
        <>
          <ul>
            <Row row={data.email} />
            {data.jobs.map((job) => (
              <Row key={job.key} row={job} />
            ))}
            <Row row={data.database} />
            <Row row={data.storage} />
          </ul>

          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <p className="text-sm font-medium text-slate-900">{t('status.app.title')}</p>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">{t('status.app.version')}</dt>
                <dd className="text-slate-700" dir="ltr">
                  {data.app.version}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">{t('status.app.commit')}</dt>
                <dd className="text-slate-700" dir="ltr">
                  {data.app.commit.slice(0, 7)}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">{t('status.app.environment')}</dt>
                <dd className="text-slate-700">{data.app.environment}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">{t('status.app.demo')}</dt>
                <dd className="text-slate-700">
                  {data.app.demoMode ? t('status.app.demoOn') : t('status.app.demoOff')}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-slate-400">
              {t('status.checkedAt', {
                when: new Date(data.checkedAt).toLocaleTimeString(locale, {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              })}
            </p>
          </div>

          <div className="mt-5">
            <button
              type="button"
              onClick={() => void sendTestEmail()}
              disabled={sendTest.isPending}
              className="btn-primary inline-flex items-center gap-2"
            >
              {sendTest.isPending ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <MailIcon className="size-4" />
              )}
              {t('status.test.button')}
            </button>
            {result && <p className="mt-2 text-sm text-slate-600">{result}</p>}
          </div>
        </>
      )}
    </section>
  );
}
