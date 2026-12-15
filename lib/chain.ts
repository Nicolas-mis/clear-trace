import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// ---------------------------------------------------------------------------
// Hash chain for the visit log. EVERY write path (simulate, manual append,
// extension ingest) must go through appendVisits() so the chain stays valid.
//
//   hash = SHA-256( JSON.stringify([prev_hash, seq, url, domain, title,
//                                   started_at (ISO, UTC), duration_s]) )
//
// JSON.stringify of an array is unambiguous even if a title contains "|" or
// quotes. Entry 1 uses prev_hash = "GENESIS".
// ---------------------------------------------------------------------------

export const GENESIS = "GENESIS";

export type VisitInput = {
  url: string;
  domain: string;
  title: string;
  started_at: string; // any date string; normalized to ISO UTC
  duration_s: number;
};

export type HashedFields = VisitInput & { seq: number; prev_hash: string };

export function normalizeStartedAt(value: string): string {
  return new Date(value).toISOString();
}

export function computeHash(v: HashedFields): string {
  const canonical = JSON.stringify([
    v.prev_hash,
    v.seq,
    v.url,
    v.domain,
    v.title,
    normalizeStartedAt(v.started_at),
    v.duration_s,
  ]);
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function domainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export type InsertedVisit = HashedFields & { id: string; hash: string };

// Appends visits to the owner's chain, in order. Two appends racing for the
// same seq hit the unique (owner_id, seq) constraint; we then re-read the
// tip and retry, so the chain never forks.
export async function appendVisits(
  supabase: SupabaseClient,
  ownerId: string,
  visits: VisitInput[],
): Promise<InsertedVisit[]> {
  if (visits.length === 0) return [];

  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: tip, error: tipError } = await supabase
      .from("visits")
      .select("seq, hash")
      .eq("owner_id", ownerId)
      .order("seq", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (tipError) throw new Error(`Could not read the log: ${tipError.message}`);

    let seq = tip?.seq ?? 0;
    let prev = tip?.hash ?? GENESIS;
    const rows = visits.map((v) => {
      seq += 1;
      const fields: HashedFields = {
        url: v.url,
        domain: v.domain,
        title: v.title,
        started_at: normalizeStartedAt(v.started_at),
        duration_s: Math.max(0, Math.round(v.duration_s)),
        seq,
        prev_hash: prev,
      };
      const hash = computeHash(fields);
      prev = hash;
      return { ...fields, owner_id: ownerId, hash };
    });

    // One INSERT statement: all rows are added or none are.
    const { data, error } = await supabase
      .from("visits")
      .insert(rows)
      .select("id, seq, url, domain, title, started_at, duration_s, prev_hash, hash");

    if (!error) return data as InsertedVisit[];
    if (error.code !== "23505") throw new Error(`Could not save visits: ${error.message}`);
    // 23505 = unique violation: someone else appended first. Retry from the new tip.
  }
  throw new Error("The log is busy. Please try again.");
}
