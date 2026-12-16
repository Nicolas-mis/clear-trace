import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetch-all";

// Tasks 18–19: rule-based activity summary of the last 7 days. Everything is
// computed on the server from the owner's own log by fixed rules; nothing is
// sent to any outside service.

const DAYS = 7;

export type WeeklyData = {
  days: number;
  totalSeconds: number;
  visitCount: number;
  siteCount: number;
  topDomains: { domain: string; seconds: number }[];
  busiestDay: { day: string; seconds: number } | null; // in the viewer's time zone
  activeDays: number;
  ruleCount: number;
  flags: { total: number; unreviewed: number; domains: string[] };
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

  const visits = await fetchAll<{ domain: string; started_at: string; duration_s: number }>(
    (from, to) =>
      supabase
        .from("visits")
        .select("domain, started_at, duration_s")
        .eq("owner_id", ownerId)
        .gte("started_at", since)
        .lte("started_at", until)
        .order("seq", { ascending: true })
        .range(from, to),
  );

  type FlagRow = { id: string; reviewed: boolean; visit: { domain: string } | null };
  // Flags whose visit falls in the same window (inner join on visits).
  const flags = await fetchAll<FlagRow>(
    (from, to) =>
      supabase
        .from("flags")
        .select("id, reviewed, visit:visits!inner(domain, started_at)")
        .eq("owner_id", ownerId)
        .gte("visit.started_at", since)
        .lte("visit.started_at", until)
        .order("id", { ascending: true })
        .range(from, to) as unknown as PromiseLike<{
        data: FlagRow[] | null;
        error: { message: string } | null;
      }>,
  );

  const { count: ruleCount, error: ruleError } = await supabase
    .from("flag_rules")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId);
  if (ruleError) throw new Error(ruleError.message);

  const byDomain = new Map<string, number>();
  const byDay = new Map<string, number>();
  const dayFmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  let totalSeconds = 0;
  for (const v of visits) {
    totalSeconds += v.duration_s;
    byDomain.set(v.domain, (byDomain.get(v.domain) ?? 0) + v.duration_s);
    const day = dayFmt.format(new Date(v.started_at));
    byDay.set(day, (byDay.get(day) ?? 0) + v.duration_s);
  }

  const busiest = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    days: DAYS,
    totalSeconds,
    visitCount: visits.length,
    siteCount: byDomain.size,
    topDomains: [...byDomain.entries()]
      .map(([domain, seconds]) => ({ domain, seconds }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, 3),
    busiestDay: busiest ? { day: busiest[0], seconds: busiest[1] } : null,
    activeDays: byDay.size,
    ruleCount: ruleCount ?? 0,
    flags: {
      total: flags.length,
      unreviewed: flags.filter((f) => !f.reviewed).length,
      domains: [...new Set(flags.map((f) => f.visit?.domain).filter((d): d is string => !!d))],
    },
  };
}

// "about 4 hours", "2 hours and 6 minutes", "45 minutes", "less than a minute"
export function spokenDuration(totalSeconds: number): string {
  const minutes = Math.round(totalSeconds / 60);
  if (minutes < 1) return "less than a minute";
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (minutes < 60) return plural(minutes, "minute");
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `about ${plural(h, "hour")}` : `${plural(h, "hour")} and ${plural(m, "minute")}`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

// 3 to 5 plain-language sentences.
export function activitySummary(d: WeeklyData): string {
  const sentences: string[] = [];

  // 1. Overall picture
  sentences.push(
    `Over the last ${d.days} days, this browser was used for ${spokenDuration(d.totalSeconds)} across ${d.siteCount === 1 ? "1 website" : `${d.siteCount} different websites`}.`,
  );

  // 2. Busiest day
  if (d.busiestDay) {
    sentences.push(
      d.activeDays === 1
        ? `All of it happened on ${d.busiestDay.day}.`
        : `The busiest day was ${d.busiestDay.day}, with ${spokenDuration(d.busiestDay.seconds)} of browsing.`,
    );
  }

  // 3. Top three sites and time on each
  const top = d.topDomains.map((t) => `${t.domain} (${spokenDuration(t.seconds)})`);
  if (top.length === 1) sentences.push(`All of the time was spent on ${top[0]}.`);
  else if (top.length > 1) sentences.push(`Most of the time went to ${list(top)}.`);

  // 4. Flagged sites, and 5. how many flags still need review
  if (d.ruleCount === 0) {
    sentences.push("No flag rules are set up yet, so no visits were flagged.");
  } else if (d.flags.total === 0) {
    sentences.push("None of the visits matched your flag rules.");
  } else {
    const shown = d.flags.domains.slice(0, 3);
    const more = d.flags.domains.length - shown.length;
    const sites =
      more > 0
        ? `${shown.join(", ")} and ${more} other ${more === 1 ? "site" : "sites"}`
        : list(shown);
    sentences.push(
      `Flagged sites were visited ${d.flags.total === 1 ? "once" : `${d.flags.total} times`}, on ${sites}.`,
    );
    sentences.push(
      d.flags.unreviewed === 0
        ? "All of those flags have already been reviewed."
        : d.flags.unreviewed === 1
          ? "One of those flags still needs your review."
          : `${d.flags.unreviewed} of those flags still need your review.`,
    );
  }

  return sentences.join(" ");
}
