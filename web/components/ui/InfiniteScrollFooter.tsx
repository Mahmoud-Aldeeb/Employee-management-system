'use client';

import { Loader2Icon } from 'lucide-react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { useT } from '@/components/i18n/LocaleProvider';

interface InfiniteScrollFooterProps {
  itemCount: number;
  pageCount: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isError: boolean;
  onLoadMore: () => void;
  compact?: boolean;
}

const LOOK_AHEAD = '0px 0px 400px 0px';

export default function InfiniteScrollFooter({
  itemCount,
  pageCount,
  hasNextPage,
  isFetchingNextPage,
  isError,
  onLoadMore,
  compact = false,
}: InfiniteScrollFooterProps) {
  const t = useT();
  const sentinel = useRef<HTMLDivElement>(null);
  const loadMore = useEffectEvent(() => onLoadMore());
  const waiting = hasNextPage && !isFetchingNextPage && !isError;

  useEffect(() => {
    const target = sentinel.current;
    if (!waiting || !target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: LOOK_AHEAD },
    );
    observer.observe(target);

    return () => observer.disconnect();
  }, [waiting, itemCount]);

  return (
    <div
      className={`flex flex-col items-center gap-2 text-sm ${compact ? 'py-2' : 'mt-6 py-4'}`}
    >
      <div ref={sentinel} aria-hidden="true" className="h-px w-full" />
      {isFetchingNextPage && (
        <p role="status" className="flex items-center gap-2 text-slate-500">
          <Loader2Icon className="size-4 animate-spin" /> {t('common.loadingMore')}
        </p>
      )}
      {isError && !isFetchingNextPage && (
        <p role="alert" className="flex items-center gap-2 text-slate-600">
          {t('common.loadFailed')}
          <button
            type="button"
            onClick={onLoadMore}
            className="font-medium text-indigo-600 hover:text-indigo-700"
          >
            {t('common.retry')}
          </button>
        </p>
      )}
      {waiting && (
        <button
          type="button"
          onClick={onLoadMore}
          className="sr-only text-indigo-600 focus:not-sr-only focus:font-medium"
        >
          {t('common.loadMore')}
        </button>
      )}
      {!hasNextPage && pageCount > 1 && itemCount > 0 && (
        <p className="text-xs text-slate-400">{t('common.endOfList')}</p>
      )}
    </div>
  );
}
