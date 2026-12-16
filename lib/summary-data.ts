import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetch-all";
import { formatDuration } from "./format";

// Task 18: condense the last 7 days of visits into a small summary object.
// Only domains, durations, per-day totals and flag counts are used: no
// full URLs or page titles leave the server.

const DAYS = 7;
const TOP_DOMAINS = 10;

export type WeeklyData = {
  days: number;
  totalSeconds: number;
  visitCount: number;
  siteCount: number;
  topDomains: { domain: string; seconds: number; visits: number }[];
  perDay: { day: string; seconds: number }[]; // in the viewer's time zone
  flags: { total: number; unreviewed: number; byRule: { rule: string; count: number }[] };
};

export function safeTimeZone(input: unknown): string {
  if (typeof input !== "string" || input.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: input });
    return input;
  } catch {
    return "UTC";
  }
}

export async function getWeeklyData(
  supabase: SupabaseClient,
  ownerId: string,
  nowMs: number,
  timeZone: string,
): Promise<WeeklyData> {
  const since = new Date(nowMs - DAYS * 24 * 60 * 60_000).toISOString();
  const until = new Date(nowMs).toISOString();

  const visits = await fetchAll<{ id: string; domain: string; started_at: string; duration_s: number }>(
    (from, to) =>
      supabase
        .from("visits")
        .select("id, domain, started_at, duration_s")
        .eq("owner_id", ownerId)
        .gte("started_at", since)
        .lte("started_at", until)
        .order("seq", { ascending: true })
        .range(from, to),
  );

  // Flags whose visit falls in the same window (inner join on visits).
  const flags = await fetchAll<{
    id: string;
    reviewed: boolean;
    rule: { type: string; value: string } | null;
  }>((from, to) =>
    supabase
      .from("flags")
      .select("id, reviewed, rule:flag_rules(type, value), visit:visits!inner(started_at)")
      .eq("owner_id", ownerId)
      .gte("visit.started_at", since)
      .lte("visit.started_at", until)
      .order("id", { ascending: true })
      .range(from, to) as unknown as PromiseLike<{
      data: { id: string; reviewed: boolean; rule: { type: string; value: string } | null }[] | null;
      error: { message: string } | null;
    }>,
  );

  const byDomain = new Map<string, { seconds: number; visits: number }>();
  const byDay = new Map<string, number>();
  const dayFmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  let totalSeconds = 0;
  for (const v of visits) {
    totalSeconds += v.duration_s;
    const d = byDomain.get(v.domain) ?? { seconds: 0, visits: 0 };
    d.seconds += v.duration_s;
    d.visits += 1;
    byDomain.set(v.domain, d);
    const day = dayFmt.format(new Date(v.started_at));
    byDay.set(day, (byDay.get(day) ?? 0) + v.duration_s);
  }

  const byRule = new Map<string, number>();
  for (const f of flags) {
    const key = f.rule ? `${f.rule.type}: ${f.rule.value}` : "deleted rule";
    byRule.set(key, (byRule.get(key) ?? 0) + 1);
  }

  return {
    days: DAYS,
    totalSeconds,
    visitCount: visits.length,
    siteCount: byDomain.size,
    topDomains: [...byDomain.entries()]
      .map(([domain, d]) => ({ domain, ...d }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, TOP_DOMAINS),
    perDay: [...byDay.entries()].map(([day, seconds]) => ({ day, seconds })),
    flags: {
      total: flags.length,
      unreviewed: flags.filter((f) => !f.reviewed).length,
      byRule: [...byRule.entries()]
        .map(([rule, count]) => ({ rule, count }))
        .sort((a, b) => b.count - a.count),
    },
  };
}

// The condensed text sent to Claude.
export function toPromptText(d: WeeklyData): string {
  const lines = [
    `Period: last ${d.days} days`,
    `Total time: ${formatDuration(d.totalSeconds)} across ${d.visitCount} visits to ${d.siteCount} different sites`,
    "",
    "Time per site (top sites):",
    ...d.topDomains.map(
      (t) => `- ${t.domain}: ${formatDuration(t.seconds)} (${t.visits} ${t.visits === 1 ? "visit" : "visits"})`,
    ),
    "",
    "Time per day:",
    ...d.perDay.map((p) => `- ${p.day}: ${formatDuration(p.seconds)}`),
    "",
    `Flagged visits (matched the owner's flag rules): ${d.flags.total}, of which ${d.flags.unreviewed} not yet reviewed`,
    ...d.flags.byRule.map((r) => `- ${r.rule}: ${r.count}`),
  ];
  return lines.join("\n");
}

// Task 19: rule-based fallback (top domains, total time, flag count).
export function basicSummary(d: WeeklyData): string {
  const top = d.topDomains
    .slice(0, 3)
    .map((t) => `${t.domain} (${formatDuration(t.seconds)})`);
  const topText =
    top.length > 1 ? `${top.slice(0, -1).join(", ")} and ${top.at(-1)}` : (top[0] ?? "");
  const parts = [
    `In the last ${d.days} days, the browser was used for ${formatDuration(d.totalSeconds)} across ${d.visitCount} ${d.visitCount === 1 ? "visit" : "visits"} to ${d.siteCount} ${d.siteCount === 1 ? "site" : "sites"}.`,
    topText ? `Most time went to ${topText}.` : "",
    d.flags.total > 0
      ? `${d.flags.total} ${d.flags.total === 1 ? "visit" : "visits"} matched your flag rules (${d.flags.unreviewed} not yet reviewed).`
      : "No visits matched your flag rules.",
  ];
  return parts.filter(Boolean).join(" ");
}
