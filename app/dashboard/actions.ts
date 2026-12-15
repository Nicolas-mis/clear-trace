"use server";

import { refresh } from "next/cache";
import { appendVisits } from "@/lib/chain";
import { flagNewVisits } from "@/lib/flags";
import { formatDuration } from "@/lib/format";
import { simulateBrowsing } from "@/lib/simulate";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { verifyChain, type VerifyResult } from "@/lib/verify";

export type ActionResult = { ok: boolean; message: string } | null;

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("You are not logged in.");
  return user;
}

// Task 13: add realistic fake visits through the SAME hash-chain code.
export async function simulateBrowsingAction(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const supabase = await createClient();

    const { data: tip } = await supabase
      .from("visits")
      .select("started_at, duration_s")
      .eq("owner_id", user.id)
      .order("seq", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastEndMs = tip ? new Date(tip.started_at).getTime() + tip.duration_s * 1000 : null;

    const visits = simulateBrowsing({ nowMs: Date.now(), lastEndMs });
    if (visits.length === 0) {
      return { ok: false, message: "The log is already up to date. Wait a minute and try again." };
    }
    const inserted = await appendVisits(supabase, user.id, visits);
    const flagged = await flagNewVisits(supabase, user.id, inserted);

    refresh();
    return {
      ok: true,
      message: `Added ${inserted.length} simulated visits to the log${flagged ? ` (${flagged} flagged)` : ""}.`,
    };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

// Task 12: recompute the whole chain.
export async function verifyLogAction(): Promise<VerifyResult | { ok: false; message: string; error: true }> {
  try {
    const user = await requireUser();
    const supabase = await createClient();
    return await verifyChain(supabase, user.id);
  } catch (e) {
    return { ok: false, message: errorMessage(e), error: true };
  }
}

// Task 14 (DEMO ONLY): edit one stored entry directly with the secret key,
// the way someone with database access might try to hide a visit. The
// original values are saved so "Repair demo" can put them back.
export async function tamperDemoAction(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("demo_tamper_backups")
      .select("visit_id")
      .eq("owner_id", user.id)
      .limit(1)
      .maybeSingle();
    if (existing) return { ok: false, message: "An entry is already tampered with. Repair it first." };

    // Target: the longest visit (not the newest one), as if someone shortened it.
    const { data: target, error } = await admin
      .from("visits")
      .select("id, seq, url, domain, title, started_at, duration_s")
      .eq("owner_id", user.id)
      .gt("duration_s", 60)
      .order("duration_s", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!target) return { ok: false, message: "Add some visits first (Simulate browsing)." };

    const { error: backupError } = await admin.from("demo_tamper_backups").insert({
      visit_id: target.id,
      owner_id: user.id,
      original: target,
    });
    if (backupError) throw new Error(backupError.message);

    const { error: updateError } = await admin
      .from("visits")
      .update({ duration_s: 30 })
      .eq("id", target.id)
      .eq("owner_id", user.id);
    if (updateError) throw new Error(updateError.message);

    refresh();
    return {
      ok: true,
      message: `Tampered with entry #${target.seq}: its ${target.domain} visit was shortened from ${formatDuration(target.duration_s)} to 30s. Now click "Verify log".`,
    };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

export async function repairDemoAction(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const admin = createAdminClient();

    const { data: backups, error } = await admin
      .from("demo_tamper_backups")
      .select("visit_id, original")
      .eq("owner_id", user.id);
    if (error) throw new Error(error.message);
    if (!backups?.length) return { ok: false, message: "Nothing to repair." };

    for (const b of backups) {
      const o = b.original as {
        url: string;
        domain: string;
        title: string;
        started_at: string;
        duration_s: number;
      };
      const { error: restoreError } = await admin
        .from("visits")
        .update({
          url: o.url,
          domain: o.domain,
          title: o.title,
          started_at: o.started_at,
          duration_s: o.duration_s,
        })
        .eq("id", b.visit_id)
        .eq("owner_id", user.id);
      if (restoreError) throw new Error(restoreError.message);
      await admin.from("demo_tamper_backups").delete().eq("visit_id", b.visit_id);
    }

    refresh();
    return { ok: true, message: "Restored the original entry. Verify again to see the log is intact." };
  } catch (e) {
    return { ok: false, message: errorMessage(e) };
  }
}

function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong.";
}
