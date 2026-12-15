"use client";

import { useActionState, useEffect, useState } from "react";
import { createPairingCodeAction, type PairingCodeResult } from "../device-actions";

// "Pair a browser" button + the code with a live countdown (task 25).
export default function PairCode() {
  const [result, run, pending] = useActionState<PairingCodeResult>(createPairingCodeAction, null);
  const expiresAt = result?.ok ? Date.parse(result.expiresAt) : null;
  const secondsLeft = useSecondsLeft(expiresAt);
  const expired = expiresAt !== null && secondsLeft === 0;

  return (
    <div className="mt-3">
      {result?.ok && !expired && (
        <div className="mb-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-center">
          <div className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            Pairing code
          </div>
          <div className="mt-1 font-mono text-3xl font-semibold tracking-[0.3em]">
            {result.code.slice(0, 3)} {result.code.slice(3)}
          </div>
          <div className="mt-1 text-xs text-zinc-500">
            Enter it in the Clear Trace extension. Expires in {formatLeft(secondsLeft)}.
          </div>
        </div>
      )}
      {expired && (
        <p className="mb-3 text-sm text-zinc-500">That code expired. Create a new one.</p>
      )}
      {result && !result.ok && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {result.message}
        </p>
      )}
      <form action={run}>
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-100 disabled:opacity-60"
        >
          {pending ? "Creating code…" : result?.ok && !expired ? "New code" : "Pair a browser"}
        </button>
      </form>
    </div>
  );
}

function useSecondsLeft(expiresAt: number | null): number {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (expiresAt === null) return;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(id);
      clearTimeout(first);
    };
  }, [expiresAt]);
  if (expiresAt === null) return 0;
  if (now === null) return 600;
  return Math.max(0, Math.round((expiresAt - now) / 1000));
}

function formatLeft(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
