"use client";

import { useActionState } from "react";
import type { ActionResult } from "../actions";
import { addRuleAction } from "../flag-actions";

export default function AddRuleForm() {
  const [result, run, pending] = useActionState<ActionResult, FormData>(addRuleAction, null);

  return (
    <form action={run} className="mt-3">
      <div className="flex gap-2">
        <select
          name="type"
          defaultValue="domain"
          aria-label="Rule type"
          className="rounded-lg border border-zinc-300 bg-white px-2 py-2 text-sm"
        >
          <option value="domain">Domain</option>
          <option value="keyword">Keyword</option>
        </select>
        <input
          name="value"
          placeholder="tiktok.com or a keyword"
          aria-label="Domain or keyword"
          maxLength={100}
          className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-zinc-900 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-60"
        >
          {pending ? "Adding…" : "Add"}
        </button>
      </div>
      {result && (
        <p
          role="status"
          className={`mt-2 text-sm ${result.ok ? "text-emerald-700" : "text-red-700"}`}
        >
          {result.message}
        </p>
      )}
    </form>
  );
}
