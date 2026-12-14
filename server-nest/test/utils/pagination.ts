interface Getter {
  get(url: string): PromiseLike<{ status: number; body: any }>;
}

export async function listAll<T>(agent: Getter, path: string): Promise<T[]> {
  const rows: T[] = [];
  const separator = path.includes('?') ? '&' : '?';
  let cursor: string | null = null;

  do {
    const next: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
    const url = `${path}${separator}limit=50${next}`;
    const res = await agent.get(url);
    if (res.status !== 200) {
      throw new Error(`GET ${url} answered ${res.status}`);
    }
    rows.push(...(res.body.data as T[]));
    cursor = (res.body.nextCursor as string | null) ?? null;
  } while (cursor);

  return rows;
}
