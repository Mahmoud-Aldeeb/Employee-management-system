import {
  keepPreviousData,
  useInfiniteQuery,
  type QueryKey,
} from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/lib/api";
import type { CursorPage } from "@/types";

export const LIST_PAGE_SIZE = 20;

interface InfiniteListOptions {
  queryKey: QueryKey;
  path: string;
  params?: Record<string, unknown>;
  pageSize?: number;
  enabled?: boolean;
}

export function useInfiniteList<T, Extra extends object = object>({
  queryKey,
  path,
  params,
  pageSize = LIST_PAGE_SIZE,
  enabled = true,
}: InfiniteListOptions) {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, path, { params, pageSize }],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const { data } = await api.get<CursorPage<T> & Extra>(path, {
        params: {
          ...params,
          limit: pageSize,
          ...(pageParam ? { cursor: pageParam } : {}),
        },
      });
      return data;
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
    enabled,
  });

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  );

  return { ...query, items, firstPage: query.data?.pages[0] };
}
