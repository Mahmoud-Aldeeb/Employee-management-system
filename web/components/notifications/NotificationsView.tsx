'use client';

import { CheckCheckIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import Loading from '@/components/Loading';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import {
  NOTIFICATIONS_PAGE_SIZE,
  useMarkAllNotificationsRead,
  useNotifications,
} from '@/hooks/use-notifications';
import { useOpenNotification } from '@/hooks/use-open-notification';
import { getErrorMessage } from '@/lib/errors';
import type { MessageKey } from '@/lib/i18n/messages';
import NotificationItem from './NotificationItem';

const TABS: { key: MessageKey; unreadOnly: boolean }[] = [
  { key: 'notifications.tab.all', unreadOnly: false },
  { key: 'notifications.tab.unread', unreadOnly: true },
];

export default function NotificationsView() {
  const { t } = useDisplay();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const list = useNotifications({
    limit: NOTIFICATIONS_PAGE_SIZE,
    unreadOnly,
  });
  const failed = list.isError && !list.data;
  const total = list.firstPage?.total;
  const markAllRead = useMarkAllNotificationsRead();
  const open = useOpenNotification();

  useEffect(() => {
    if (failed) toast.error(getErrorMessage(list.error, t('notifications.loadFailed')));
  }, [failed, list.error, t]);

  const handleMarkAll = () =>
    markAllRead.mutate(undefined, {
      onError: (failure) => toast.error(getErrorMessage(failure)),
    });

  const renderBody = () => {
    if (list.isPending) return <Loading fullScreen={false} />;
    if (!list.data) {
      return (
        <p className="py-12 text-center text-slate-500">{t('notifications.loadFailed')}</p>
      );
    }
    if (list.items.length === 0) {
      return (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white py-16 text-center text-slate-400">
          {unreadOnly ? t('notifications.caughtUp') : t('notifications.empty')}
        </p>
      );
    }
    return (
      <section
        aria-label={t('notifications.listAria')}
        aria-busy={list.isPlaceholderData}
        className={`card overflow-hidden transition-opacity ${list.isPlaceholderData ? 'opacity-60' : ''}`}
      >
        <ul className="divide-y divide-slate-100">
          {list.items.map((entry) => (
            <NotificationItem key={entry.id} entry={entry} onSelect={open} />
          ))}
        </ul>
      </section>
    );
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{t('notifications.title')}</h1>
          <p className="page-subtitle">{t('notifications.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={handleMarkAll}
          disabled={(list.firstPage?.unreadCount ?? 0) === 0 || markAllRead.isPending}
          className="btn-secondary flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <CheckCheckIcon className="size-4" /> {t('notifications.markAll')}
        </button>
      </div>

      <div className="mb-4 flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={unreadOnly === tab.unreadOnly}
            onClick={() => setUnreadOnly(tab.unreadOnly)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${unreadOnly === tab.unreadOnly
                ? 'bg-slate-900 text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
          >
            {t(tab.key)}
          </button>
        ))}
      </div>

      {renderBody()}

      {list.data && (
        <>
          {total !== undefined && total > 0 && (
            <p className="mt-3 text-sm text-slate-500">
              {t(total === 1 ? 'notifications.count.one' : 'notifications.count.other', {
                count: total,
              })}
            </p>
          )}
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
