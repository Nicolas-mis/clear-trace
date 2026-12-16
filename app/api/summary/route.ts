import { activitySummary, getWeeklyData, safeTimeZone } from "@/lib/summary-data";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

// Tasks 18–19: POST /api/summary  { timeZone?: "America/Chicago" }
// -> { text }  A rule-based activity summary of the last 7 days, built on the
// server from the owner's own log. No outside service is called.

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return json({ error: "Not logged in" }, 401);

  const body = (await request.json().catch(() => ({}))) as { timeZone?: unknown };
  const timeZone = safeTimeZone(body.timeZone);

  const supabase = await createClient();
  try {
    const data = await getWeeklyData(supabase, user.id, Date.now(), timeZone);
    if (data.visitCount === 0) {
      return json({
        text: "No browsing was recorded in the last 7 days. Use Simulate browsing or pair a browser to add some.",
      });
    }
    return json({ text: activitySummary(data) });
  } catch {
    return json({ error: "Could not read your visits. Try again." }, 500);
  }
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}
