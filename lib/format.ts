// Small display helpers, safe on server and client.

export const PAGE_SIZE = 25;

// Which page of the newest-first visit table shows entry `seq`.
export function pageForSeq(seq: number, latestSeq: number): number {
  return Math.max(1, Math.ceil((latestSeq - seq + 1) / PAGE_SIZE));
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return sec > 0 && m < 10 ? `${m}m ${sec}s` : `${m}m`;
  return `${sec}s`;
}

export function shortHash(hash: string | null | undefined, length = 10): string {
  if (!hash) return "—";
  return hash.length > length ? `${hash.slice(0, length)}…` : hash;
}
