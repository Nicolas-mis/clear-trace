import { fetchAll } from "@/lib/fetch-all";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

// Task 21: download the full visit log as CSV, including the hash chain
// (seq, prev_hash, hash), oldest entry first. Values are exported exactly as
// stored so anyone can recompute the hashes from the file.

type Row = {
  seq: number;
  started_at: string;
  duration_s: number;
  domain: string;
  url: string;
  title: string;
  prev_hash: string;
  hash: string;
};

const COLUMNS: (keyof Row)[] = [
  "seq",
  "started_at",
  "duration_s",
  "domain",
  "url",
  "title",
  "prev_hash",
  "hash",
];

// RFC 4180: quote fields containing a comma, quote or line break; double quotes.
function csvField(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Not logged in", { status: 401 });

  const supabase = await createClient();
  let rows: Row[];
  try {
    rows = await fetchAll<Row>((from, to) =>
      supabase
        .from("visits")
        .select("seq, started_at, duration_s, domain, url, title, prev_hash, hash")
        .eq("owner_id", user.id)
        .order("seq", { ascending: true })
        .range(from, to),
    );
  } catch {
    return new Response("Could not export the log", { status: 500 });
  }

  const lines = [
    COLUMNS.join(","),
    ...rows.map((r) =>
      COLUMNS.map((c) =>
        csvField(c === "started_at" ? new Date(r.started_at).toISOString() : r[c]),
      ).join(","),
    ),
  ];
  // BOM so Excel opens UTF-8 titles correctly.
  const body = "﻿" + lines.join("\r\n") + "\r\n";
  const date = new Date().toISOString().slice(0, 10);

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clear-trace-log-${date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
