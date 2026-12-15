"use client";

import Link from "next/link";
import { useActionState } from "react";
import { pageForSeq } from "@/lib/format";
import { verifyLogAction } from "../actions";

type Result = Awaited<ReturnType<typeof verifyLogAction>> | null;

// Latest hash + "Verify log" button (task 12).
export default function VerifyPanel({
  latestHash,
  latestSeq,
}: {
  latestHash: string | null;
  latestSeq: number | null;
}) {
  const [result, run, pending] = useActionState<Result>(verifyLogAction, null);

  return (
    <div className="flex h-full flex-col">
      <div className="text-sm font-medium text-zinc-500">
        Latest hash{latestSeq ? ` (entry #${latestSeq})` : ""}
      </div>
      <code
        className="mt-1 block break-all font-mono text-xs leading-5 text-zinc-800"
        title={latestHash ?? undefined}
      >
        {latestHash ?? "No entries yet"}
      </code>

      <div className="mt-auto flex items-center gap-3 pt-3">
        <form action={run}>
          <button
            type="submit"
            disabled={pending || !latestHash}
            className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50"
          >
            {pending ? "Verifying…" : "Verify log"}
          </button>
        </form>
        {result && !pending && <VerifyMessage result={result} latestSeq={latestSeq ?? 0} />}
      </div>
    </div>
  );
}

function VerifyMessage({ result, latestSeq }: { result: NonNullable<Result>; latestSeq: number }) {
  if (result.ok) {
    return (
      <p role="status" className="text-sm font-medium text-emerald-700">
        ✓ Log intact: {result.count} {result.count === 1 ? "entry" : "entries"} verified
      </p>
    );
  }
  if ("error" in result) {
    return (
      <p role="alert" className="text-sm text-red-700">
        {result.message}
      </p>
    );
  }
  return (
    <p role="alert" className="text-sm font-medium text-red-700">
      ✗ Broken at entry #{result.brokenSeq}.{" "}
      <span className="font-normal">{result.message}</span>{" "}
      <Link
        href={`/dashboard?page=${pageForSeq(result.brokenSeq, latestSeq)}`}
        scroll={false}
        className="font-normal underline"
      >
        View entry
      </Link>
    </p>
  );
}
