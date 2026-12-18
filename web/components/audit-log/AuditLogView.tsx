'use client';

import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import {
  EMPTY_AUDIT_FILTERS,
  useAuditLogs,
  type AuditFilterValues,
} from '@/hooks/use-audit-logs';
import { useDebounce } from '@/hooks/use-debounce';
import { getErrorMessage } from '@/lib/errors';
import AuditLogFilters from './AuditLogFilters';
import AuditLogList from './AuditLogList';

export default function AuditLogView() {
  const { t } = useDisplay();
  const [filters, setFilters] = useState<AuditFilterValues>(EMPTY_AUDIT_FILTERS);
  const search = useDebounce(filters.search);
  const list = useAuditLogs({ ...filters, search });
  const failed = list.isError && !list.data;
  const total = list.firstPage?.total;

  useEffect(() => {
    if (failed) toast.error(getErrorMessage(list.error, t('auditLog.loadFailed')));
  }, [failed, list.error, t]);

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <h1 className="page-title">{t('auditLog.title')}</h1>
        <p className="page-subtitle">{t('auditLog.subtitle')}</p>
      </div>

      <AuditLogFilters values={filters} onChange={setFilters} />

      {list.isPending ? (
        <Loading fullScreen={false} />
      ) : !list.data ? (
        <p className="py-12 text-center text-slate-500">{t('auditLog.loadFailed')}</p>
      ) : (
        <>
          {total !== undefined && total > 0 && (
            <p className="mb-3 text-sm text-slate-500">
              {t(total === 1 ? 'auditLog.count.one' : 'auditLog.count.other', { count: total })}
            </p>
          )}
          <AuditLogList entries={list.items} dimmed={list.isPlaceholderData} />
          <InfiniteScrollFooter
            itemCount={list.items.length}
            pageCount={list.data.pages.length}
            hasNextPage={list.hasNextPage}
            isFetchingNextPage={list.isFetchingNextPage}
            isError={list.isFetchNextPageError}
            onLoadMore={() => {
              void list.fetchNextPage();
            }}
          />
        </>
      )}
    </div>
  );
}
