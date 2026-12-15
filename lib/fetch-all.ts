import "server-only";

const PAGE = 1000; // Supabase's Data API returns at most 1000 rows per request.

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

// Reads every row of a query, 1000 at a time. `query(from, to)` must apply
// .range(from, to) and a stable .order().
export async function fetchAll<T>(query: (from: number, to: number) => PageResult<T>): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) return all;
  }
}
