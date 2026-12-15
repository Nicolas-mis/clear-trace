import type { Rule } from "@/lib/flags";
import { deleteRuleAction } from "../flag-actions";
import AddRuleForm from "./AddRuleForm";
import SubmitButton from "./SubmitButton";

// Task 15: the owner's domain and keyword rules.
export default function FlagRulesPanel({ rules }: { rules: Rule[] }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5">
      <h2 className="text-sm font-semibold">Flag rules</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Visits to these domains (and their subdomains), or with these keywords in the URL or title,
        are flagged for review.
      </p>
      <AddRuleForm />

      {rules.length > 0 ? (
        <ul className="mt-4 divide-y divide-zinc-100 border-t border-zinc-100">
          {rules.map((r) => (
            <li key={r.id} className="flex items-center justify-between py-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-zinc-600">
                  {r.type}
                </span>
                <span className="truncate font-medium">{r.value}</span>
              </span>
              <form action={deleteRuleAction}>
                <input type="hidden" name="id" value={r.id} />
                <SubmitButton
                  pendingText="Removing…"
                  title={`Remove rule ${r.value} and its flags`}
                  className="text-zinc-500 hover:text-red-700 disabled:opacity-50"
                >
                  Remove
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-zinc-400">No rules yet.</p>
      )}
    </section>
  );
}
