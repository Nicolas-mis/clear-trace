"use client";

import Link from "next/link";
import { useActionState } from "react";
import { pageForSeq } from "@/lib/format";
import { repairDemoAction, tamperDemoAction, type ActionResult } from "../actions";

// DEMO ONLY (task 14): shows that "Verify log" catches an edited entry.
export default function TamperPanel({
  tampered,
  hasVisits,
  latestSeq,
}: {
  tampered: { seq: number; domain: string } | null;
  hasVisits: boolean;
  latestSeq: number;
}) {
  const [tamperResult, tamper, tampering] = useActionState<ActionResult>(tamperDemoAction, null);
  const [repairResult, repair, repairing] = useActionState<ActionResult>(repairDemoAction, null);
  const result = tampered ? tamperResult : repairResult;

  return (
    <section className="rounded-xl border border-amber-300 bg-amber-50 p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide">
          Demo only
        </span>
        Tamper test
      </h2>
      <p className="mt-2 text-sm text-amber-900/80">
        Edits one stored entry directly in the database, bypassing the app, the way someone with
        database access might hide a visit. Then use <strong>Verify log</strong> to catch it.
      </p>

      {tampered ? (
        <>
          <p className="mt-3 text-sm font-medium text-amber-900">
            Entry #{tampered.seq} ({tampered.domain}) is currently tampered with.{" "}
            <Link
              href={`/dashboard?page=${pageForSeq(tampered.seq, latestSeq)}`}
              scroll={false}
              className="font-normal underline"
            >
              View entry
            </Link>
          </p>
          <form action={repair} className="mt-3">
            <button
              type="submit"
              disabled={repairing}
              className="w-full rounded-lg bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60"
            >
              {repairing ? "Repairing…" : "Repair demo"}
            </button>
          </form>
        </>
      ) : (
        <form action={tamper} className="mt-3">
          <button
            type="submit"
            disabled={tampering || !hasVisits}
            className="w-full rounded-lg border border-amber-400 bg-white px-4 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            {tampering ? "Tampering…" : "Simulate tampering"}
          </button>
        </form>
      )}

      {result && (
        <p
          role="status"
          className={`mt-3 text-sm ${result.ok ? "text-amber-900" : "text-red-700"}`}
        >
          {result.message}
        </p>
      )}
    </section>
  );
}
