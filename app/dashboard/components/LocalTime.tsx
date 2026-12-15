"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

// Shows a timestamp in the viewer's own time zone. The server doesn't know
// that zone, so it renders UTC first and the browser swaps in local time.
export default function LocalTime({ iso }: { iso: string }) {
  const isClient = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const date = new Date(iso);
  const text = isClient
    ? date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "UTC",
        timeZoneName: "short",
      });
  return (
    <time dateTime={iso} title={date.toISOString()}>
      {text}
    </time>
  );
}
