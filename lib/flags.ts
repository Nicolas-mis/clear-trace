import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetch-all";

// Flag rules (tasks 15–17). Flags live in their own table, so creating or
// reviewing them never touches the hashed visit log.

export type RuleType = "domain" | "keyword";
export type Rule = { id: string; type: RuleType; value: string };
type VisitForMatch = { id: string; url: string; domain: string; title: string };

// "https://www.TikTok.com/foryou" -> "tiktok.com"; keywords are lowercased.
export function normalizeRuleValue(type: RuleType, raw: string): string {
  const v = raw.trim().toLowerCase();
  if (type === "keyword") return v;
  return v
    .replace(/^[a-z]+:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#:]/)[0]
    .replace(/\.$/, "");
}

export function isValidDomain(value: string): boolean {
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value);
}

// A domain rule matches the domain itself and its subdomains
// ("google.com" matches "docs.google.com"). A keyword rule matches the URL
// or the page title, case-insensitively.
export function ruleMatches(rule: Rule, visit: VisitForMatch): boolean {
  if (rule.type === "domain") {
    const d = visit.domain.toLowerCase();
    return d === rule.value || d.endsWith(`.${rule.value}`);
  }
  return (
    visit.url.toLowerCase().includes(rule.value) || visit.title.toLowerCase().includes(rule.value)
  );
}

// Creates flags for every (visit, rule) match. Existing flags are kept as
// they are (ON CONFLICT DO NOTHING), so a reviewed flag stays reviewed.
export async function saveFlags(
  supabase: SupabaseClient,
  ownerId: string,
  visits: VisitForMatch[],
  rules: Rule[],
): Promise<number> {
  const rows: { owner_id: string; visit_id: string; rule_id: string }[] = [];
  for (const v of visits) {
    for (const r of rules) {
      if (ruleMatches(r, v)) rows.push({ owner_id: ownerId, visit_id: v.id, rule_id: r.id });
    }
  }
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase
      .from("flags")
      .upsert(rows.slice(i, i + 500), { onConflict: "visit_id,rule_id", ignoreDuplicates: true });
    if (error) throw new Error(`Could not save flags: ${error.message}`);
  }
  return rows.length;
}

export async function getRules(supabase: SupabaseClient, ownerId: string): Promise<Rule[]> {
  const { data, error } = await supabase
    .from("flag_rules")
    .select("id, type, value")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data as Rule[];
}

// Runs on every append: check the new visits against all rules.
export async function flagNewVisits(
  supabase: SupabaseClient,
  ownerId: string,
  visits: VisitForMatch[],
): Promise<number> {
  const rules = await getRules(supabase, ownerId);
  if (rules.length === 0 || visits.length === 0) return 0;
  return saveFlags(supabase, ownerId, visits, rules);
}

// Runs when a rule is added: check every existing visit against it.
export async function flagExistingVisits(
  supabase: SupabaseClient,
  ownerId: string,
  rule: Rule,
): Promise<number> {
  const visits = await fetchAll<VisitForMatch>((from, to) =>
    supabase
      .from("visits")
      .select("id, url, domain, title")
      .eq("owner_id", ownerId)
      .order("seq", { ascending: true })
      .range(from, to),
  );
  return saveFlags(supabase, ownerId, visits, [rule]);
}
