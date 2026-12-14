import { api } from "@/lib/api";
import type { CursorPage } from "@/types";

const EXPORT_PAGE_SIZE = 50;

export async function fetchAllPages<T>(
  path: string,
  params: Record<string, unknown> = {},
) {
  const items: T[] = [];
  let cursor: string | null = null;

  do {
    const { data }: { data: CursorPage<T> } = await api.get<CursorPage<T>>(
      path,
      {
        params: {
          ...params,
          limit: EXPORT_PAGE_SIZE,
          ...(cursor ? { cursor } : {}),
        },
      },
    );
    items.push(...data.data);
    cursor = data.nextCursor ?? null;
  } while (cursor);

  return items;
}
