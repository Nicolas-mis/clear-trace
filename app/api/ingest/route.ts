import { appendVisits, domainFromUrl, type VisitInput } from "@/lib/chain";
import { bearerToken, hashToken } from "@/lib/devices";
import { flagNewVisits } from "@/lib/flags";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/ingest   Authorization: Bearer <device token>
// { visits: [{ url, title, startedAt: ISO string, durationS: number }, ...] }
// -> 200 { accepted, skipped }
//
// Visits go through appendVisits(), the SAME hash-chain code the dashboard
// uses, so they are chained, verifiable and flagged like any other visit.

const MAX_BATCH = 100;
const MAX_DURATION_S = 24 * 60 * 60;
const MAX_AGE_MS = 30 * 24 * 60 * 60_000;
const CLOCK_SKEW_MS = 5 * 60_000;

export async function POST(request: Request) {
  const token = bearerToken(request);
  if (!token) return json({ error: "Missing device token. Pair this browser again." }, 401);

  const admin = createAdminClient();
  const { data: device, error } = await admin
    .from("devices")
    .select("id, owner_id")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (error) return json({ error: "Server error" }, 500);
  if (!device) return json({ error: "This browser is no longer paired. Pair it again." }, 401);

  let body: { visits?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Send JSON: { visits: [...] }" }, 400);
  }
  if (!Array.isArray(body.visits)) return json({ error: "visits must be an array" }, 400);
  if (body.visits.length > MAX_BATCH) {
    return json({ error: `Send at most ${MAX_BATCH} visits at a time` }, 413);
  }

  const now = Date.now();
  const visits: VisitInput[] = [];
  let skipped = 0;
  for (const raw of body.visits) {
    const v = toVisit(raw, now);
    if (v) visits.push(v);
    else skipped++;
  }
  // Keep the chain in time order within the batch.
  visits.sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));

  try {
    const inserted = await appendVisits(admin, device.owner_id, visits);
    await flagNewVisits(admin, device.owner_id, inserted);
    await admin
      .from("devices")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", device.id);
    return json({ accepted: inserted.length, skipped }, 200);
  } catch (e) {
    console.error("ingest failed:", e);
    return json({ error: "Could not save visits. They will be retried." }, 500);
  }
}

// Validates one visit from the extension. Returns null to skip it.
function toVisit(raw: unknown, now: number): VisitInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  const url = typeof r.url === "string" ? r.url.trim().slice(0, 2048) : "";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  // Only real web pages: no chrome://, about:, file:, extension pages, etc.
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;

  const startedMs = typeof r.startedAt === "string" ? Date.parse(r.startedAt) : NaN;
  if (!Number.isFinite(startedMs)) return null;
  if (startedMs > now + CLOCK_SKEW_MS || startedMs < now - MAX_AGE_MS) return null;

  const duration = typeof r.durationS === "number" ? Math.round(r.durationS) : NaN;
  if (!Number.isFinite(duration) || duration < 1 || duration > MAX_DURATION_S) return null;

  const title = typeof r.title === "string" ? r.title.trim().slice(0, 300) : "";
  const domain = domainFromUrl(url);
  if (!domain) return null;

  return { url, domain, title, started_at: new Date(startedMs).toISOString(), duration_s: duration };
}

function json(data: unknown, status: number) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
