"use client";

import { useState } from "react";

type Summary =
  | { source: "ai"; text: string; model: string }
  | { source: "basic"; text: string; label: string; reason: string }
  | { source: "empty"; text: string };

// Task 18: "Summarize last 7 days" button. Calls the server route, which
// talks to the Anthropic API; the key never reaches the browser.
export default function SummaryPanel() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function summarize() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.text) {
        setError(data?.error ?? "Couldn't create a summary. Try again.");
      } else {
        setSummary(data as Summary);
      }
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold">Weekly summary</h2>
          <p className="mt-0.5 text-sm text-zinc-500">
            A short, plain-language summary of the last 7 days. Only site names, times and flag
            counts are used.
          </p>
        </div>
        <button
          type="button"
          onClick={summarize}
          disabled={pending}
          className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60"
        >
          {pending ? "Summarizing…" : summary ? "Summarize again" : "Summarize last 7 days"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {summary && (
        <div className="mt-4 rounded-lg bg-zinc-50 p-4" role="status">
          {summary.source === "basic" && (
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">
                {summary.label}
              </span>
              <span className="text-zinc-500">{summary.reason}</span>
            </div>
          )}
          <p className="leading-7 text-zinc-800">{summary.text}</p>
          {summary.source === "ai" && (
            <p className="mt-2 text-xs text-zinc-400">Written by AI ({summary.model}). It can make mistakes.</p>
          )}
        </div>
      )}
    </section>
  );
}
