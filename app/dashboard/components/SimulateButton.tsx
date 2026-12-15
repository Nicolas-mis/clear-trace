"use client";

import { useActionState } from "react";
import { simulateBrowsingAction, type ActionResult } from "../actions";

export default function SimulateButton({
  label = "Simulate browsing",
  size = "md",
}: {
  label?: string;
  size?: "md" | "lg";
}) {
  const [result, run, pending] = useActionState<ActionResult>(simulateBrowsingAction, null);

  return (
    <div>
      <form action={run}>
        <button
          type="submit"
          disabled={pending}
          className={`rounded-lg bg-zinc-900 font-medium text-white hover:bg-zinc-700 disabled:opacity-60 ${
            size === "lg" ? "px-6 py-3 text-base" : "w-full px-4 py-2.5 text-sm"
          }`}
        >
          {pending ? "Simulating…" : label}
        </button>
      </form>
      {result && (
        <p
          role="status"
          className={`mt-2 text-sm ${result.ok ? "text-emerald-700" : "text-red-700"}`}
        >
          {result.message}
        </p>
      )}
    </div>
  );
}
