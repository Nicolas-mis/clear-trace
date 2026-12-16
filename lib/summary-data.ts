import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAll } from "./fetch-all";
import { formatDuration } from "./format";

// Task 18: a CONDENSED view of the last 7 days. Only domains, time spent,
// visit counts and flag counts leave the server: no full URLs or page titles.

export type SummaryInput = {
  timeZone: string;
  periodStart: string; // ISO
  periodEnd: string; // ISO
  totalSeconds: number;
  visitCount: number;
  distinctDomains: number;
  domains: { domain: string; seconds: number; visits: number; flaggedVisits: number }[];
  days: { date: string; seconds: number; visits: number }[]; // local dates in timeZone
  lateNightSeconds: number; // 22:00–06:00 local time
  flags: { rule: string; matches: number; unreviewed: number }[];
};

type RuleRef = { type: string; value: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const TOP_DOMAINS = 15;

export function safeTimeZone(tz: unknown): string {
  if (typeof tz !== "string" || !tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export async function buildSummaryInput(
  supabase: SupabaseClient,
  ownerId: string,
  nowMs: number,
  timeZone: string,
): Promise<SummaryInput> {
  const start = new Date(nowMs - 7 * DAY_MS).toISOString();
  const end = new Date(nowMs).toISOString();

  const visits = await fetchAll<{ id: string; domain: string; started_at: string; duration_s: number }>(
    (from, to) =>
      supabase
        .from("visits")
        .select("id, domain, started_at, duration_s")
        .eq("owner_id", ownerId)
        .gte("started_at", start)
        .lte("started_at", end)
        .order("seq", { ascending: true })
        .range(from, to),
  );

  const flagRows = await fetchAll<{
    visit_id: string;
    reviewed: boolean;
    // Supabase's inferred type for a joined row is an array; at runtime it
    // is a single object for this many-to-one join. Accept both.
    rule: RuleRef | RuleRef[] | null;
  }>((from, to) =>
    supabase
      .from("flags")
      .select("visit_id, reviewed, rule:flag_rules(type, value)")
      .eq("owner_id", ownerId)
      .order("id", { ascending: true })
      .range(from, to),
  );

  const inPeriod = new Set(visits.map((v) => v.id));
  const flagged = new Set<string>();
  const byRule = new Map<string, { matches: number; unreviewed: number }>();
  for (const f of flagRows) {
    if (!inPeriod.has(f.visit_id)) continue;
    flagged.add(f.visit_id);
    const rule = Array.isArray(f.rule) ? f.rule[0] : f.rule;
    const key = rule ? `${rule.type}: ${rule.value}` : "deleted rule";
    const r = byRule.get(key) ?? { matches: 0, unreviewed: 0 };
    r.matches += 1;
    if (!f.reviewed) r.unreviewed += 1;
    byRule.set(key, r);
  }

  const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const hourFmt = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" });

  const byDomain = new Map<string, { seconds: number; visits: number; flaggedVisits: number }>();
  const byDay = new Map<string, { seconds: number; visits: number }>();
  let totalSeconds = 0;
  let lateNightSeconds = 0;

  for (const v of visits) {
    totalSeconds += v.duration_s;
    const d = byDomain.get(v.domain) ?? { seconds: 0, visits: 0, flaggedVisits: 0 };
    d.seconds += v.duration_s;
    d.visits += 1;
    if (flagged.has(v.id)) d.flaggedVisits += 1;
    byDomain.set(v.domain, d);

    const when = new Date(v.started_at);
    const day = dateFmt.format(when);
    const dd = byDay.get(day) ?? { seconds: 0, visits: 0 };
    dd.seconds += v.duration_s;
    dd.visits += 1;
    byDay.set(day, dd);

    const hour = Number(hourFmt.format(when));
    if (hour >= 22 || hour < 6) lateNightSeconds += v.duration_s;
  }

  return {
    timeZone,
    periodStart: start,
    periodEnd: end,
    totalSeconds,
    visitCount: visits.length,
    distinctDomains: byDomain.size,
    domains: [...byDomain.entries()]
      .map(([domain, d]) => ({ domain, ...d }))
      .sort((a, b) => b.seconds - a.seconds)
      .slice(0, TOP_DOMAINS),
    days: [...byDay.entries()]
      .map(([date, d]) => ({ date, ...d }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    lateNightSeconds,
    flags: [...byRule.entries()]
      .map(([rule, r]) => ({ rule, ...r }))
      .sort((a, b) => b.matches - a.matches),
  };
}

// Task 19: fallback when the AI is unavailable. Plain facts only.
export function basicSummary(input: SummaryInput): string {
  if (input.visitCount === 0) {
    return "No browsing was recorded in the last 7 days.";
  }
  const top = input.domains
    .slice(0, 3)
    .map((d) => `${d.domain} (${formatDuration(d.seconds)})`)
    .join(", ");
  const flagMatches = input.flags.reduce((s, f) => s + f.matches, 0);
  const unreviewed = input.flags.reduce((s, f) => s + f.unreviewed, 0);

  const lines = [
    `In the last 7 days, ${input.visitCount} visits to ${input.distinctDomains} different sites were recorded, about ${formatDuration(input.totalSeconds)} in total.`,
    `Most time was spent on ${top}.`,
    flagMatches === 0
      ? "No visits matched your flag rules."
      : `${flagMatches} ${flagMatches === 1 ? "visit matched" : "visits matched"} your flag rules${unreviewed ? ` (${unreviewed} not reviewed yet)` : ""}.`,
  ];
  return lines.join("\n");
}

// Compact text block that is sent to the model.
export function summaryInputAsText(input: SummaryInput): string {
  const lines = [
    `Time zone: ${input.timeZone}`,
    `Period: last 7 days (${input.periodStart.slice(0, 10)} to ${input.periodEnd.slice(0, 10)})`,
    `Total time: ${formatDuration(input.totalSeconds)} across ${input.visitCount} visits to ${input.distinctDomains} sites`,
    `Time between 10 pm and 6 am: ${formatDuration(input.lateNightSeconds)}`,
    "",
    "Top sites by time (domain | time | visits | flagged visits):",
    ...input.domains.map(
      (d) => `- ${d.domain} | ${formatDuration(d.seconds)} | ${d.visits} | ${d.flaggedVisits}`,
    ),
    "",
    "Time per day (local date | time | visits):",
    ...input.days.map((d) => `- ${d.date} | ${formatDuration(d.seconds)} | ${d.visits}`),
    "",
    input.flags.length
      ? "Flag rules matched (rule | matching visits | not yet reviewed):"
      : "Flag rules matched: none",
    ...input.flags.map((f) => `- ${f.rule} | ${f.matches} | ${f.unreviewed}`),
  ];
  return lines.join("\n");
}
