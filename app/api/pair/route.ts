import {
  bearerToken,
  clientIp,
  hashToken,
  newDeviceToken,
  recordFailure,
  tooManyFailures,
} from "@/lib/devices";
import { createAdminClient } from "@/lib/supabase/admin";

// POST /api/pair  { code: "123456", deviceName?: "Chrome on Mac" }
// -> 200 { token, deviceId }   (token is shown to the extension only once)
// The extension has no login session, so this uses the server-only admin
// client and is protected by the one-time, 10-minute code plus a rate limit.
export async function POST(request: Request) {
  let body: { code?: unknown; deviceName?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Send JSON: { code }" }, 400);
  }

  const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
  if (!/^\d{6}$/.test(code)) return json({ error: "The code must be 6 digits." }, 400);

  const name =
    typeof body.deviceName === "string" && body.deviceName.trim()
      ? body.deviceName.trim().slice(0, 60)
      : "Chrome browser";

  const admin = createAdminClient();
  const ip = clientIp(request);

  try {
    if (await tooManyFailures(admin, ip)) {
      return json({ error: "Too many wrong codes. Wait 10 minutes and try again." }, 429);
    }

    const now = new Date().toISOString();
    // Clean up expired codes from everyone, then claim this one. DELETE ...
    // RETURNING is atomic, so a code can only ever be used once.
    await admin.from("pairing_codes").delete().lt("expires_at", now);
    const { data: claimed, error } = await admin
      .from("pairing_codes")
      .delete()
      .eq("code", code)
      .gt("expires_at", now)
      .select("owner_id")
      .maybeSingle();
    if (error) throw new Error(error.message);

    if (!claimed) {
      await recordFailure(admin, ip);
      return json({ error: "That code is wrong or has expired. Create a new one on the dashboard." }, 400);
    }

    const token = newDeviceToken();
    const { data: device, error: deviceError } = await admin
      .from("devices")
      .insert({ owner_id: claimed.owner_id, name, token_hash: hashToken(token), last_seen_at: now })
      .select("id")
      .single();
    if (deviceError) throw new Error(deviceError.message);

    return json({ token, deviceId: device.id, deviceName: name }, 200);
  } catch (e) {
    console.error("pair failed:", e);
    return json({ error: "Pairing failed on the server. Try again." }, 500);
  }
}

// DELETE /api/pair  Authorization: Bearer <device token>
// Lets the extension's "Unpair" button delete its own device.
export async function DELETE(request: Request) {
  const token = bearerToken(request);
  if (!token) return json({ error: "Missing device token" }, 401);
  const admin = createAdminClient();
  const { error } = await admin.from("devices").delete().eq("token_hash", hashToken(token));
  if (error) return json({ error: "Server error" }, 500);
  return json({ ok: true }, 200);
}

function json(data: unknown, status: number) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
