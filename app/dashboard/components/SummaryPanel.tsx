"use client";

import { useActionState } from "react";
import { generateSummaryAction, type SummaryResult } from "../summary-actions";
import LocalTime from "./LocalTime";

// Tasks 18–20: "Summarize last 7 days" button and the result.
export default function SummaryPanel() {
  const [result, run, pending] = useActionState<SummaryResult, FormData>(
    generateSummaryAction,
    null,
  );

  return (
    <section className="rounded-xl border border-zinc-200 bg-white">
      <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3">
        <div>
          <h2 className="font-semibold">Weekly summary</h2>
          <p className="text-sm text-zinc-500">
            A short plain-language summary of the last 7 days. Only site names, time spent and flag
            counts are used.
          </p>
        </div>
        <form
          action={(formData) => {
            formData.set("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
            return run(formData);
          }}
        >
          <button
            type="submit"
            disabled={pending}
            className="whitespace-nowrap rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60"
          >
            {pending ? "Summarizing…" : result ? "Summarize again" : "Summarize last 7 days"}
          </button>
        </form>
      </div>

      <div className="px-5 py-4" aria-live="polite">
        {pending && !result && <p className="text-sm text-zinc-500">Writing the summary…</p>}
        {!pending && !result && (
          <p className="text-sm text-zinc-400">No summary yet.</p>
        )}

        {result?.kind === "error" && (
          <p role="alert" className="text-sm text-red-700">
            {result.message}
          </p>
        )}

        {result && result.kind !== "error" && (
          <div className={pending ? "opacity-50" : ""}>
            {result.kind === "ai" ? (
              <span className="inline-flex rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                AI summary
              </span>
            ) : (
              <span className="inline-flex rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                AI unavailable - basic summary
              </span>
            )}
            <p className="mt-2 max-w-4xl whitespace-pre-line leading-7 text-zinc-800">
              {result.text}
            </p>
            <p className="mt-2 text-xs text-zinc-400">
              Generated <LocalTime iso={result.generatedAt} />
              {result.kind === "ai" ? ` by ${result.model}` : ` · ${result.reason}`}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
