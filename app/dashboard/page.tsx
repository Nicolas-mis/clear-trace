import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDashboardData } from "@/lib/dashboard-data";
import { formatDuration } from "@/lib/format";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import AppHeader from "./components/AppHeader";
import DevicesPanel from "./components/DevicesPanel";
import FlagRulesPanel from "./components/FlagRulesPanel";
import FlagsPanel from "./components/FlagsPanel";
import SimulateButton from "./components/SimulateButton";
import SummaryPanel from "./components/SummaryPanel";
import TamperPanel from "./components/TamperPanel";
import VerifyPanel from "./components/VerifyPanel";
import VisitTable from "./components/VisitTable";

export const metadata: Metadata = { title: "Dashboard · Clear Trace" };

// Desktop dashboard (tasks 7–14). The user-specific part loads inside
// <Suspense>, as Next.js 16 requires for request data.
export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardContent({
  searchParams,
}: {
  searchParams: PageProps<"/dashboard">["searchParams"];
}) {
  // proxy.ts already redirects logged-out visitors; check again here anyway.
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard");

  const params = await searchParams;
  const requestedPage = Number(typeof params.page === "string" ? params.page : 1) || 1;
  const showAllFlags = params.flags === "all";

  const supabase = await createClient();
  const data = await getDashboardData(supabase, user.id, requestedPage, showAllFlags);
  const isEmpty = data.totalVisits === 0;

  return (
    <>
      <AppHeader email={user.email} />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-8 py-8">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
            <p className="mt-1 text-sm text-zinc-500">
              Browsing activity on your shared browser, in a tamper-evident log.
            </p>
          </div>
        </div>

        {isEmpty ? (
          <>
            <EmptyState />
            <div className="mx-auto mt-6 max-w-md">
              <DevicesPanel devices={data.devices} />
            </div>
          </>
        ) : (
          <>
            {/* Stats row */}
            <div className="mt-6 grid grid-cols-4 gap-4">
              <StatCard label="Visits recorded" value={data.totalVisits.toLocaleString("en-US")} />
              <StatCard label="Total time" value={formatDuration(data.totalSeconds)} />
              <StatCard
                label="Unreviewed flags"
                value={String(data.unreviewedCount)}
                hint={`${data.totalFlagCount} flagged in total · ${data.rules.length} ${data.rules.length === 1 ? "rule" : "rules"}`}
                alert={data.unreviewedCount > 0}
              />
              <div className="rounded-xl border border-zinc-200 bg-white p-5">
                <VerifyPanel
                  key={`${data.latest?.hash}-${data.tampered?.seq ?? "clean"}`}
                  latestHash={data.latest?.hash ?? null}
                  latestSeq={data.latest?.seq ?? null}
                />
              </div>
            </div>

            {/* Main area: log table + sidebar */}
            <div className="mt-6 grid grid-cols-[minmax(0,1fr)_340px] items-start gap-6">
              <div className="space-y-6">
                <SummaryPanel />
                <FlagsPanel
                  flags={data.flags}
                  showAll={data.showAllFlags}
                  unreviewedCount={data.unreviewedCount}
                  totalCount={data.totalFlagCount}
                  hasRules={data.rules.length > 0}
                  page={data.page}
                />
                <VisitTable
                  visits={data.visits}
                  page={data.page}
                  pageCount={data.pageCount}
                  totalVisits={data.totalVisits}
                  flaggedVisitIds={data.flaggedVisitIds}
                  tamperedSeq={data.tampered?.seq ?? null}
                  showAllFlags={data.showAllFlags}
                />
              </div>

              <aside className="space-y-6">
                <section className="rounded-xl border border-zinc-200 bg-white p-5">
                  <h2 className="text-sm font-semibold">Add demo data</h2>
                  <p className="mt-1 mb-3 text-sm text-zinc-500">
                    Adds a realistic browsing session through the same hash-chain code real visits
                    use.
                  </p>
                  <SimulateButton />
                </section>

                <FlagRulesPanel rules={data.rules} />

                <DevicesPanel devices={data.devices} />

                <section className="rounded-xl border border-zinc-200 bg-white p-5">
                  <h2 className="text-sm font-semibold">Top sites by time</h2>
                  <ul className="mt-3 space-y-2.5">
                    {data.topDomains.map((d) => (
                      <li key={d.domain}>
                        <div className="flex justify-between text-sm">
                          <span className="truncate font-medium">{d.domain}</span>
                          <span className="ml-3 shrink-0 tabular-nums text-zinc-500">
                            {formatDuration(d.seconds)}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-zinc-100">
                          <div
                            className="h-1.5 rounded-full bg-zinc-800"
                            style={{
                              width: `${Math.max(3, (d.seconds / data.topDomains[0].seconds) * 100)}%`,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>

                <TamperPanel
                  tampered={data.tampered}
                  hasVisits={!isEmpty}
                  latestSeq={data.latest?.seq ?? 0}
                />
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}

function StatCard({
  label,
  value,
  hint,
  alert = false,
}: {
  label: string;
  value: string;
  hint?: string;
  alert?: boolean;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5">
      <div className="text-sm font-medium text-zinc-500">{label}</div>
      <div
        className={`mt-2 text-3xl font-semibold tracking-tight tabular-nums ${alert ? "text-red-700" : ""}`}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-zinc-400">{hint}</div>}
    </div>
  );
}

function EmptyState() {
  return (
    <section className="mt-8 rounded-xl border border-dashed border-zinc-300 bg-white px-10 py-16 text-center">
      <div className="mx-auto max-w-xl">
        <h2 className="text-xl font-semibold">No browsing activity yet</h2>
        <p className="mt-3 text-zinc-600">
          Clear Trace records which websites were visited and for how long. Each entry is linked to
          the one before it by a SHA-256 hash, so any later edit can be detected.
        </p>
        <p className="mt-2 text-zinc-600">
          To try it without installing anything, add a week of realistic demo browsing. Or pair
          a browser with the Clear Trace Chrome extension below.
        </p>
        <div className="mt-8 flex justify-center">
          <SimulateButton size="lg" />
        </div>
      </div>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <AppHeader email={null} />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-8 py-8">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <div className="mt-6 grid grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-zinc-200" />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_340px] gap-6">
          <div className="h-96 animate-pulse rounded-xl bg-zinc-200" />
          <div className="h-96 animate-pulse rounded-xl bg-zinc-200" />
        </div>
      </main>
    </div>
  );
}
