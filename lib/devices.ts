import "server-only";
import { createHash, randomBytes, randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// Browser pairing for the Chrome extension (tasks 25–27).
//
// 1. The owner clicks "Pair a browser" -> a 6-digit code (valid 10 minutes)
//    is stored in pairing_codes.
// 2. The extension sends the code to /api/pair. The server deletes the code
//    (one use only) and creates a device with a random secret token. Only
//    the SHA-256 of the token is stored.
// 3. The extension sends visits to /api/ingest with "Authorization: Bearer
//    <token>". The server finds the device by the token's hash.

export const CODE_TTL_MINUTES = 10;

export function newPairingCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(header.trim());
  return match ? match[1] : null;
}

// Best-effort client IP (Vercel sets x-forwarded-for).
export function clientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] ?? request.headers.get("x-real-ip") ?? "unknown").trim().slice(0, 64);
}

const MAX_FAILURES = 10;
const WINDOW_MS = 10 * 60_000;

// Rate limit for code guessing: max 10 failed tries per IP per 10 minutes.
// Uses the pairing_attempts table (supabase/002_pairing_rate_limit.sql).
export async function tooManyFailures(admin: SupabaseClient, ip: string): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { count, error } = await admin
    .from("pairing_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip", ip)
    .gte("created_at", since);
  if (error) throw new Error(`Rate limit check failed: ${error.message}`);
  return (count ?? 0) >= MAX_FAILURES;
}

export async function recordFailure(admin: SupabaseClient, ip: string): Promise<void> {
  await admin.from("pairing_attempts").insert({ ip });
  // Keep the table small: drop attempts older than an hour.
  await admin
    .from("pairing_attempts")
    .delete()
    .lt("created_at", new Date(Date.now() - 60 * 60_000).toISOString());
}
