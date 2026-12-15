"use server";

import { refresh } from "next/cache";
import {
  flagExistingVisits,
  isValidDomain,
  normalizeRuleValue,
  type Rule,
  type RuleType,
} from "@/lib/flags";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import type { ActionResult } from "./actions";

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("You are not logged in.");
  return user;
}

const msg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

// Task 15/16: add a rule, then flag matching visits already in the log.
export async function addRuleAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const type = formData.get("type") === "keyword" ? "keyword" : ("domain" as RuleType);
    const value = normalizeRuleValue(type, String(formData.get("value") ?? ""));

    if (!value) return { ok: false, message: "Enter a domain or keyword." };
    if (value.length > 100) return { ok: false, message: "That's too long (100 characters max)." };
    if (type === "domain" && !isValidDomain(value)) {
      return { ok: false, message: "Enter a domain like tiktok.com." };
    }
    if (type === "keyword" && value.length < 2) {
      return { ok: false, message: "Keywords need at least 2 characters." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("flag_rules")
      .insert({ owner_id: user.id, type, value })
      .select("id, type, value")
      .single();
    if (error) {
      if (error.code === "23505") return { ok: false, message: "You already have that rule." };
      throw new Error(error.message);
    }

    const matched = await flagExistingVisits(supabase, user.id, data as Rule);
    refresh();
    return {
      ok: true,
      message: `Added ${type} rule "${value}". ${matched} existing ${matched === 1 ? "visit" : "visits"} flagged.`,
    };
  } catch (e) {
    return { ok: false, message: msg(e) };
  }
}

// Deleting a rule also deletes its flags (ON DELETE CASCADE). The log is untouched.
export async function deleteRuleAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("flag_rules")
    .delete()
    .eq("id", String(formData.get("id")))
    .eq("owner_id", user.id);
  if (error) throw new Error(error.message);
  refresh();
}

// Task 17: only the flag's own `reviewed` fields change; the hashed log does not.
export async function markReviewedAction(formData: FormData): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("flags")
    .update({ reviewed: true, reviewed_at: new Date().toISOString() })
    .eq("id", String(formData.get("id")))
    .eq("owner_id", user.id);
  if (error) throw new Error(error.message);
  refresh();
}

export async function markAllReviewedAction(): Promise<void> {
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("flags")
    .update({ reviewed: true, reviewed_at: new Date().toISOString() })
    .eq("owner_id", user.id)
    .eq("reviewed", false);
  if (error) throw new Error(error.message);
  refresh();
}
