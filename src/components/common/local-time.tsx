"use client";

import { useSyncExternalStore } from "react";

/**
 * Current time shared by every `LocalTime`, refreshed once a minute while
 * any is mounted. Read through `useSyncExternalStore` so render stays pure
 * and the server snapshot is null: prerendering never reads the clock, and
 * server and client HTML match until hydration.
 */
let currentTime = 0;
let subscribers = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribeToClock(listener: () => void) {
  listeners.add(listener);
  if (subscribers++ === 0) {
    timer = setInterval(() => {
      currentTime = Date.now();
      listeners.forEach((notify) => notify());
    }, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (--subscribers === 0) clearInterval(timer);
  };
}

function getClientTime(): number {
  if (currentTime === 0) currentTime = Date.now();
  return currentTime;
}

const getServerTime = () => null;

const absolute = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const absoluteUtc = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

function formatRelative(target: number, now: number): string {
  const minutes = Math.round((target - now) / 60_000);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 48) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

/**
 * Renders an ISO timestamp in the viewer's time zone, or relative to now.
 * Before hydration it shows the UTC time so server and client HTML match.
 */
export function LocalTime({ iso, relativeToNow = false }: { iso: string; relativeToNow?: boolean }) {
  const now = useSyncExternalStore(subscribeToClock, getClientTime, getServerTime);
  const isClient = now !== null;
  const date = new Date(iso);
  const text = !isClient
    ? `${absoluteUtc.format(date)} UTC`
    : relativeToNow
      ? formatRelative(date.getTime(), now)
      : absolute.format(date);

  return (
    <time dateTime={iso} title={isClient ? absolute.format(date) : undefined}>
      {text}
    </time>
  );
}
