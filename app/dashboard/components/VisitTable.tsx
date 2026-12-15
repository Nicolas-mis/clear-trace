import Link from "next/link";
import type { VisitRow } from "@/lib/dashboard-data";
import { formatDuration, shortHash } from "@/lib/format";
import LocalTime from "./LocalTime";

// The hash-chained visit log (task 11), newest first.
export default function VisitTable({
  visits,
  page,
  pageCount,
  totalVisits,
  flaggedVisitIds,
  tamperedSeq,
  showAllFlags = false,
}: {
  visits: VisitRow[];
  page: number;
  pageCount: number;
  totalVisits: number;
  flaggedVisitIds: Set<string>;
  tamperedSeq: number | null;
  showAllFlags?: boolean;
}) {
  const extra = showAllFlags ? "&flags=all" : "";
  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3">
        <h2 className="font-semibold">Visit log</h2>
        <div className="flex items-center gap-4">
          <span className="text-sm text-zinc-500">
            {totalVisits} {totalVisits === 1 ? "entry" : "entries"} · append-only
          </span>
          {/* Plain link: a file download, not a page navigation. */}
          <a
            href="/api/export"
            download
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100"
          >
            Export CSV
          </a>
        </div>
      </div>

      <table className="w-full table-fixed text-left text-sm">
        <colgroup>
          <col className="w-16" />
          <col className="w-40" />
          <col />
          <col className="w-24" />
          <col className="w-36" />
        </colgroup>
        <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
          <tr>
            <th className="px-5 py-2.5 font-medium">#</th>
            <th className="px-3 py-2.5 font-medium">Started</th>
            <th className="px-3 py-2.5 font-medium">Site</th>
            <th className="px-3 py-2.5 text-right font-medium">Duration</th>
            <th className="px-5 py-2.5 font-medium">Hash</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {visits.map((v) => {
            const flagged = flaggedVisitIds.has(v.id);
            const tampered = v.seq === tamperedSeq;
            return (
              <tr key={v.id} className={tampered ? "bg-amber-50" : "hover:bg-zinc-50"}>
                <td className="px-5 py-2.5 font-mono text-xs text-zinc-500">{v.seq}</td>
                <td className="px-3 py-2.5 whitespace-nowrap text-zinc-700">
                  <LocalTime iso={v.started_at} />
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-zinc-900">{v.domain}</span>
                    {flagged && (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">
                        Flagged
                      </span>
                    )}
                    {tampered && (
                      <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                        Tampered (demo)
                      </span>
                    )}
                  </div>
                  <div className="truncate text-zinc-500" title={`${v.title}\n${v.url}`}>
                    {v.title || v.url}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-zinc-700">
                  {formatDuration(v.duration_s)}
                </td>
                <td className="px-5 py-2.5">
                  <code className="font-mono text-xs text-zinc-500" title={v.hash}>
                    {shortHash(v.hash, 12)}
                  </code>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {pageCount > 1 && (
        <div className="flex items-center justify-between border-t border-zinc-200 px-5 py-3 text-sm">
          <span className="text-zinc-500">
            Page {page} of {pageCount}
          </span>
          <div className="flex gap-2">
            <PageLink page={page - 1} extra={extra} disabled={page <= 1}>
              ← Newer
            </PageLink>
            <PageLink page={page + 1} extra={extra} disabled={page >= pageCount}>
              Older →
            </PageLink>
          </div>
        </div>
      )}
    </section>
  );
}

function PageLink({
  page,
  extra,
  disabled,
  children,
}: {
  page: number;
  extra: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const cls = "rounded-lg border border-zinc-300 px-3 py-1.5 font-medium";
  if (disabled) return <span className={`${cls} cursor-not-allowed opacity-40`}>{children}</span>;
  return (
    <Link href={`/dashboard?page=${page}${extra}`} scroll={false} className={`${cls} hover:bg-zinc-100`}>
      {children}
    </Link>
  );
}
