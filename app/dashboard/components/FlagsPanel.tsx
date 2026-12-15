import Link from "next/link";
import type { FlagRow } from "@/lib/dashboard-data";
import { formatDuration } from "@/lib/format";
import { markAllReviewedAction, markReviewedAction } from "../flag-actions";
import LocalTime from "./LocalTime";
import SubmitButton from "./SubmitButton";

// Tasks 16–17: flagged visits to review. Reviewing changes only the flags
// table, never the hashed log.
export default function FlagsPanel({
  flags,
  showAll,
  unreviewedCount,
  totalCount,
  hasRules,
  page,
}: {
  flags: FlagRow[];
  showAll: boolean;
  unreviewedCount: number;
  totalCount: number;
  hasRules: boolean;
  page: number;
}) {
  const tabHref = (all: boolean) =>
    `/dashboard?${new URLSearchParams({ ...(page > 1 ? { page: String(page) } : {}), ...(all ? { flags: "all" } : {}) })}`;
  const tab = "rounded-md px-2.5 py-1 text-sm font-medium";

  return (
    <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3">
        <div className="flex items-center gap-4">
          <h2 className="font-semibold">Flags</h2>
          <nav className="flex gap-1 rounded-lg bg-zinc-100 p-0.5" aria-label="Filter flags">
            <Link
              href={tabHref(false)}
              scroll={false}
              className={`${tab} ${!showAll ? "bg-white shadow-sm" : "text-zinc-500"}`}
            >
              To review ({unreviewedCount})
            </Link>
            <Link
              href={tabHref(true)}
              scroll={false}
              className={`${tab} ${showAll ? "bg-white shadow-sm" : "text-zinc-500"}`}
            >
              All ({totalCount})
            </Link>
          </nav>
        </div>
        {unreviewedCount > 0 && (
          <form action={markAllReviewedAction}>
            <SubmitButton
              pendingText="Marking…"
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50"
            >
              Mark all reviewed
            </SubmitButton>
          </form>
        )}
      </div>

      {flags.length === 0 ? (
        <p className="px-5 py-6 text-sm text-zinc-500">
          {!hasRules
            ? "Add a flag rule (on the right) to flag visits to specific sites or keywords."
            : showAll
              ? "No visits match your rules yet."
              : "Nothing to review. All flags have been reviewed."}
        </p>
      ) : (
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col className="w-16" />
            <col className="w-40" />
            <col />
            <col className="w-40" />
            <col className="w-24" />
            <col className="w-40" />
          </colgroup>
          <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-5 py-2 font-medium">#</th>
              <th className="px-3 py-2 font-medium">Started</th>
              <th className="px-3 py-2 font-medium">Site</th>
              <th className="px-3 py-2 font-medium">Matched rule</th>
              <th className="px-3 py-2 text-right font-medium">Duration</th>
              <th className="px-5 py-2 text-right font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {flags.map((f) => (
              <tr key={f.id} className={f.reviewed ? "text-zinc-400" : ""}>
                <td className="px-5 py-2 font-mono text-xs">{f.visit?.seq}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {f.visit && <LocalTime iso={f.visit.started_at} />}
                </td>
                <td className="px-3 py-2">
                  <span className="font-medium">{f.visit?.domain}</span>
                  <span className="ml-2 truncate text-zinc-500">{f.visit?.title}</span>
                </td>
                <td className="px-3 py-2">
                  {f.rule && (
                    <span className="rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-700">
                      {f.rule.type}: {f.rule.value}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {f.visit && formatDuration(f.visit.duration_s)}
                </td>
                <td className="px-5 py-2 text-right whitespace-nowrap">
                  {f.reviewed ? (
                    <span className="text-xs font-medium">✓ Reviewed</span>
                  ) : (
                    <form action={markReviewedAction}>
                      <input type="hidden" name="id" value={f.id} />
                      <SubmitButton
                        pendingText="Saving…"
                        className="whitespace-nowrap rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50"
                      >
                        Mark reviewed
                      </SubmitButton>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {flags.length >= 50 && (
        <p className="border-t border-zinc-100 px-5 py-2 text-xs text-zinc-500">
          Showing the 50 most recent flags.
        </p>
      )}
    </section>
  );
}
