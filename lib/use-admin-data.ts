"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getErrorMessage } from "@/lib/utils/error-message";

// A small in-memory cache for admin API reads. A screen you've already opened
// shows its last data at once while a fresh copy loads in the background, and
// screens that read the same URL (dashboard and bookings) share one request.

type Entry = { data?: unknown; error?: string; promise?: Promise<void> };

const store = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();

function emit(url: string) {
  listeners.get(url)?.forEach((listener) => listener());
}

function load(url: string): Promise<void> {
  const current = store.get(url);
  if (current?.promise) return current.promise;

  const promise = fetch(url, { cache: "no-store" })
    .then(async (res) => {
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || "Failed to load");
      store.set(url, { data: json });
    })
    .catch((error: unknown) => {
      store.set(url, { ...store.get(url), error: getErrorMessage(error, "Failed to load") });
    })
    .finally(() => {
      const entry = store.get(url);
      if (entry?.promise) store.set(url, { ...entry, promise: undefined });
      emit(url);
    });

  store.set(url, { ...current, promise });
  emit(url);
  return promise;
}

/** Start loading a URL ahead of time, e.g. when hovering a nav link. */
export function prefetchAdminData(url: string) {
  const entry = store.get(url);
  if (entry?.data === undefined && !entry?.promise) void load(url);
}

/** Refetch a URL that's already cached (after a change elsewhere made it stale). */
export function reloadAdminData(url: string) {
  if (store.has(url)) void load(url);
}

export function useAdminData<T>(url: string) {
  const subscribe = useCallback(
    (listener: () => void) => {
      let set = listeners.get(url);
      if (!set) {
        set = new Set();
        listeners.set(url, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
      };
    },
    [url],
  );

  const entry = useSyncExternalStore(
    subscribe,
    () => store.get(url),
    () => undefined,
  );

  useEffect(() => {
    void load(url);
  }, [url]);

  const refresh = useCallback(() => load(url), [url]);

  /** Change the cached data right away, before the server confirms. */
  const mutate = useCallback(
    (update: (data: T) => T) => {
      const current = store.get(url);
      if (current?.data === undefined) return;
      store.set(url, { ...current, data: update(current.data as T) });
      emit(url);
    },
    [url],
  );

  return {
    data: entry?.data as T | undefined,
    loading: entry?.data === undefined && !entry?.error,
    error: entry?.error ?? "",
    refreshing: !!entry?.promise,
    refresh,
    mutate,
  };
}
