import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeHash, GENESIS } from "./chain";
import { fetchAll } from "./fetch-all";

export type VerifyResult =
  | { ok: true; count: number; latestHash: string | null }
  | {
      ok: false;
      count: number;
      brokenSeq: number;
      reason: "data_changed" | "link_broken" | "entry_missing";
      message: string;
    };

type Row = {
  seq: number;
  url: string;
  domain: string;
  title: string;
  started_at: string;
  duration_s: number;
  prev_hash: string;
  hash: string;
};

// Walks the whole chain from entry 1 and reports the FIRST problem found.
export async function verifyChain(
  supabase: SupabaseClient,
  ownerId: string,
): Promise<VerifyResult> {
  const rows = await fetchAll<Row>((from, to) =>
    supabase
      .from("visits")
      .select("seq, url, domain, title, started_at, duration_s, prev_hash, hash")
      .eq("owner_id", ownerId)
      .order("seq", { ascending: true })
      .range(from, to),
  );

  let prev = GENESIS;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const expectedSeq = i + 1;
    const fail = (reason: "data_changed" | "link_broken" | "entry_missing", message: string) =>
      ({ ok: false, count: rows.length, brokenSeq: expectedSeq, reason, message }) as const;

    if (row.seq !== expectedSeq) {
      return fail("entry_missing", `Entry #${expectedSeq} is missing (next entry found is #${row.seq}).`);
    }
    if (row.prev_hash !== prev) {
      return fail(
        "link_broken",
        `Entry #${row.seq} does not point to the hash of entry #${row.seq - 1}.`,
      );
    }
    if (computeHash(row) !== row.hash) {
      return fail(
        "data_changed",
        `Entry #${row.seq} was changed after it was recorded (its data no longer matches its hash).`,
      );
    }
    prev = row.hash;
  }

  return { ok: true, count: rows.length, latestHash: rows.at(-1)?.hash ?? null };
}
