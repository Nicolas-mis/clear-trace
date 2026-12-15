import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetch-all";
import { getRules, type Rule } from "./flags";
import { PAGE_SIZE } from "./format";
import { createAdminClient } from "./supabase/admin";

export type VisitRow = {
  id: string;
  seq: number;
  url: string;
  domain: string;
  title: string;
  started_at: string;
  duration_s: number;
  prev_hash: string;
  hash: string;
};

export type DashboardData = {
  totalVisits: number;
  totalSeconds: number;
  topDomains: { domain: string; seconds: number; visits: number }[];
  latest: { seq: number; hash: string } | null;
  page: number;
  pageCount: number;
  visits: VisitRow[];
  tampered: { seq: number; domain: string } | null;
  rules: Rule[];
  flags: FlagRow[];
  showAllFlags: boolean;
  unreviewedCount: number;
  totalFlagCount: number;
  flaggedVisitIds: Set<string>;
  devices: DeviceRow[];
};

export type DeviceRow = { id: string; name: string; created_at: string; last_seen_at: string | null };

export async function getDevices(supabase: SupabaseClient, ownerId: string): Promise<DeviceRow[]> {
  const { data, error } = await supabase
    .from("devices")
    .select("id, name, created_at, last_seen_at")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data as DeviceRow[];
}

export type FlagRow = {
  id: string;
  reviewed: boolean;
  reviewed_at: string | null;
  rule: { type: "domain" | "keyword"; value: string } | null;
  visit: { seq: number; domain: string; title: string; started_at: string; duration_s: number } | null;
};

const FLAG_LIST_LIMIT = 50;

export async function getDashboardData(
  supabase: SupabaseClient,
  ownerId: string,
  requestedPage: number,
  showAllFlags = false,
): Promise<DashboardData> {
  // Small projection of every visit for the totals and top sites.
  const all = await fetchAll<{ seq: number; domain: string; duration_s: number; hash: string }>(
    (from, to) =>
      supabase
        .from("visits")
        .select("seq, domain, duration_s, hash")
        .eq("owner_id", ownerId)
        .order("seq", { ascending: true })
        .range(from, to),
  );

  const totalVisits = all.length;
  const totalSeconds = all.reduce((sum, v) => sum + v.duration_s, 0);

  const byDomain = new Map<string, { seconds: number; visits: number }>();
  for (const v of all) {
    const d = byDomain.get(v.domain) ?? { seconds: 0, visits: 0 };
    d.seconds += v.duration_s;
    d.visits += 1;
    byDomain.set(v.domain, d);
  }
  const topDomains = [...byDomain.entries()]
    .map(([domain, d]) => ({ domain, ...d }))
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 6);

  const last = all.at(-1);
  const pageCount = Math.max(1, Math.ceil(totalVisits / PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), pageCount);

  let visits: VisitRow[] = [];
  if (totalVisits > 0) {
    const from = (page - 1) * PAGE_SIZE;
    const { data, error } = await supabase
      .from("visits")
      .select("id, seq, url, domain, title, started_at, duration_s, prev_hash, hash")
      .eq("owner_id", ownerId)
      .order("seq", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    visits = data as VisitRow[];
  }

  // Flags (tasks 15–17)
  const pageIds = visits.map((v) => v.id);
  let flagList = supabase
    .from("flags")
    .select(
      "id, reviewed, reviewed_at, rule:flag_rules(type, value), visit:visits(seq, domain, title, started_at, duration_s)",
    )
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: true })
    .limit(FLAG_LIST_LIMIT);
  if (!showAllFlags) flagList = flagList.eq("reviewed", false);

  const [devices, rules, flagsRes, unreviewedRes, totalRes, pageFlagsRes] = await Promise.all([
    getDevices(supabase, ownerId),
    getRules(supabase, ownerId),
    flagList,
    supabase
      .from("flags")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", ownerId)
      .eq("reviewed", false),
    supabase.from("flags").select("id", { count: "exact", head: true }).eq("owner_id", ownerId),
    pageIds.length
      ? supabase.from("flags").select("visit_id").eq("owner_id", ownerId).in("visit_id", pageIds)
      : Promise.resolve({ data: [] as { visit_id: string }[], error: null }),
  ]);
  for (const r of [flagsRes, unreviewedRes, totalRes, pageFlagsRes]) {
    if (r.error) throw new Error(r.error.message);
  }
  const flags = (flagsRes.data as unknown as FlagRow[]).sort(
    (a, b) => (b.visit?.seq ?? 0) - (a.visit?.seq ?? 0),
  );

  return {
    devices,
    rules,
    flags,
    showAllFlags,
    unreviewedCount: unreviewedRes.count ?? 0,
    totalFlagCount: totalRes.count ?? 0,
    flaggedVisitIds: new Set((pageFlagsRes.data ?? []).map((f) => f.visit_id)),
    totalVisits,
    totalSeconds,
    topDomains,
    latest: last ? { seq: last.seq, hash: last.hash } : null,
    page,
    pageCount,
    visits,
    tampered: await getTamperStatus(ownerId),
  };
}

// Demo only: is one of this owner's entries currently tampered with?
export async function getTamperStatus(ownerId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("demo_tamper_backups")
    .select("original")
    .eq("owner_id", ownerId)
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const original = data.original as { seq: number; domain: string };
  return { seq: original.seq, domain: original.domain };
}
