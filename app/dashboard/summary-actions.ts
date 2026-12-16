"use server";

import { aiSummary, SUMMARY_MODEL } from "@/lib/ai-summary";
import { basicSummary, buildSummaryInput, safeTimeZone, summaryInputAsText } from "@/lib/summary-data";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

export type SummaryResult =
  | { kind: "ai"; text: string; model: string; generatedAt: string }
  | { kind: "basic"; text: string; reason: string; generatedAt: string }
  | { kind: "error"; message: string }
  | null;

// Tasks 18–19: summarize the last 7 days. Runs on the server only; the
// browser sends just its time zone and gets back plain text.
export async function generateSummaryAction(
  _prev: SummaryResult,
  formData: FormData,
): Promise<SummaryResult> {
  const user = await getCurrentUser();
  if (!user) return { kind: "error", message: "You are not logged in." };

  try {
    const supabase = await createClient();
    const now = Date.now();
    const input = await buildSummaryInput(
      supabase,
      user.id,
      now,
      safeTimeZone(formData.get("timeZone")),
    );
    const generatedAt = new Date(now).toISOString();

    if (input.visitCount === 0) {
      return { kind: "basic", text: basicSummary(input), reason: "No visits in the last 7 days.", generatedAt };
    }

    const ai = await aiSummary(summaryInputAsText(input));
    if (ai.ok) return { kind: "ai", text: ai.text, model: SUMMARY_MODEL, generatedAt };
    return { kind: "basic", text: basicSummary(input), reason: ai.reason, generatedAt };
  } catch (e) {
    console.error("summary failed:", e);
    return { kind: "error", message: "Could not load your visits for the summary. Try again." };
  }
}
