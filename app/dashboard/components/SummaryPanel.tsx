"use client";

import { useState } from "react";

// Tasks 18–19: rule-based activity summary of the last 7 days.
export default function SummaryPanel() {
  const [text, setText] = useState<string | null>(null);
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
      if (!res.ok || !data?.text) setError(data?.error ?? "Couldn't create a summary. Try again.");
      else setText(data.text);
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
          <h2 className="font-semibold">Activity summary</h2>
          <p className="mt-0.5 text-sm text-zinc-500">
            The last 7 days in a few plain sentences.
          </p>
        </div>
        <button
          type="button"
          onClick={summarize}
          disabled={pending}
          className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60"
        >
          {pending ? "Summarizing…" : text ? "Refresh summary" : "Summarize last 7 days"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}

      {text && (
        <p role="status" className="mt-4 rounded-lg bg-zinc-50 p-4 leading-7 text-zinc-800">
          {text}
        </p>
      )}
    </section>
  );
}
