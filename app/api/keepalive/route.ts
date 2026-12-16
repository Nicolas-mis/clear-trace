import { createHash, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// GET /api/keepalive
// Called once a day by a Vercel Cron job (see vercel.json) so the free
// Supabase project sees regular activity and isn't paused for inactivity.
//
// It reads ONE row id from the database and returns only { ok: true }: no
// data is ever sent back. Vercel sends "Authorization: Bearer <CRON_SECRET>"
// when the CRON_SECRET environment variable is set; any other caller gets 401.

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !matches(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const admin = createAdminClient();
  const { error } = await admin.from("flag_rules").select("id").limit(1);
  if (error) {
    console.warn("keepalive: database read failed");
    return json({ ok: false, error: "Database read failed" }, 500);
  }
  return json({ ok: true, checkedAt: new Date().toISOString() }, 200);
}

// Constant-time comparison so the secret can't be guessed by timing.
function matches(received: string, expected: string): boolean {
  const a = createHash("sha256").update(received).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function json(data: unknown, status: number) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
