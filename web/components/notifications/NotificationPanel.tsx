'use client';

import { CheckCheckIcon } from 'lucide-react';
import Link from '@/components/i18n/LocaleLink';
import { useDisplay } from '@/components/i18n/LocaleProvider';
import { toast } from 'react-hot-toast';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import {
  NOTIFICATION_PANEL_SIZE,
  useMarkAllNotificationsRead,
  useNotifications,
} from '@/hooks/use-notifications';
import { useOpenNotification } from '@/hooks/use-open-notification';
import { getErrorMessage } from '@/lib/errors';
import NotificationItem from './NotificationItem';

interface NotificationPanelProps {
  onClose: () => void;
}

export default function NotificationPanel({ onClose }: NotificationPanelProps) {
  const { t } = useDisplay();
  const list = useNotifications({
    limit: NOTIFICATION_PANEL_SIZE,
    unreadOnly: false,
  });
  const markAllRead = useMarkAllNotificationsRead();
  const open = useOpenNotification(onClose);
  const hasUnread = (list.firstPage?.unreadCount ?? 0) > 0;

  const handleMarkAll = () =>
    markAllRead.mutate(undefined, {
      onError: (error) => toast.error(getErrorMessage(error)),
    });

  const renderBody = () => {
    if (list.isPending) {
      return (
        <div
          role="status"
          aria-label={t('notifications.panelLoading')}
          className="mx-auto my-8 size-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent"
        />
      );
    }
    if (!list.data) {
      return (
        <p className="px-4 py-8 text-center text-sm text-slate-500">
          {t('notifications.panelFailed')}
        </p>
      );
    }
    if (list.items.length === 0) {
      return (
        <p className="px-4 py-8 text-center text-sm text-slate-500">
          {t('notifications.empty')}
        </p>
      );
    }
    return (
      <ul className="divide-y divide-slate-100">
        {list.items.map((entry) => (
          <NotificationItem key={entry.id} entry={entry} onSelect={open} />
        ))}
      </ul>
    );
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">{t('notifications.title')}</h2>
        <button
          type="button"
          onClick={handleMarkAll}
          disabled={!hasUnread || markAllRead.isPending}
          className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:text-slate-400"
        >
          <CheckCheckIcon className="size-3.5" /> {t('notifications.markAll')}
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto">
        {renderBody()}
        {list.data && (
          <InfiniteScrollFooter
            compact
            itemCount={list.items.length}
            pageCount={list.data.pages.length}
            hasNextPage={list.hasNextPage}
            isFetchingNextPage={list.isFetchingNextPage}
            isError={list.isFetchNextPageError}
            onLoadMore={() => {
              void list.fetchNextPage();
            }}
          />
        )}
      </div>
      <div className="border-t border-slate-100 px-4 py-2.5 text-center">
        <Link
          href="/notifications"
          onClick={onClose}
          className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
        >
          {t('notifications.viewAll')}
        </Link>
      </div>
    </div>
  );
}
