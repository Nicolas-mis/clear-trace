import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/supabase/server";
import { logOut } from "../auth/actions";

export const metadata: Metadata = { title: "Dashboard · Clear Trace" };

// Placeholder dashboard (PLAN.md task 6). The full dashboard shell is task 8.
// The heading shows instantly; the part that needs the logged-in user loads
// inside <Suspense>.
export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

async function DashboardContent() {
  // proxy.ts already redirects logged-out visitors; check again here anyway.
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/dashboard");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Logged in as <span className="font-medium text-zinc-900">{user.email}</span>
          </p>
        </div>
        <form action={logOut}>
          <button
            type="submit"
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-100"
          >
            Log out
          </button>
        </form>
      </div>

      <section className="mt-8 rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-zinc-600">
        Your visit log, flags and AI summary will appear here.
      </section>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      <div className="mt-2 h-4 w-48 animate-pulse rounded bg-zinc-200" />
      <div className="mt-8 h-24 animate-pulse rounded-xl bg-zinc-200" />
    </div>
  );
}
