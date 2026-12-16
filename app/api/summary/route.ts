import { aiSummary } from "@/lib/ai-summary";
import { basicSummary, getWeeklyData, safeTimeZone, toPromptText } from "@/lib/summary-data";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

// Tasks 18–19: POST /api/summary  { timeZone?: "America/Chicago" }
// -> { source: "ai" | "basic" | "empty", text, label?, reason?, model? }
// Runs only on the server, so ANTHROPIC_API_KEY never reaches the browser.

const FALLBACK_LABEL = "AI unavailable - basic summary";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Not logged in" }, 401);

  const body = (await request.json().catch(() => ({}))) as { timeZone?: unknown };
  const timeZone = safeTimeZone(body.timeZone);

  const supabase = await createClient();
  let data;
  try {
    data = await getWeeklyData(supabase, user.id, Date.now(), timeZone);
  } catch {
    return json({ error: "Could not read your visits. Try again." }, 500);
  }

  if (data.visitCount === 0) {
    return json({
      source: "empty",
      text: "No browsing was recorded in the last 7 days. Use Simulate browsing or pair a browser to add some.",
    });
  }

  const ai = await aiSummary(toPromptText(data));
  if (ai.ok) return json({ source: "ai", text: ai.text, model: ai.model });

  return json({ source: "basic", label: FALLBACK_LABEL, text: basicSummary(data), reason: ai.reason });
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
