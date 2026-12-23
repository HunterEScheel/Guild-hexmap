import { supabase } from "../supabase";

/** A row change, as Realtime sends it. On a delete, `old` holds only the primary key. */
export interface RowChange {
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: Record<string, unknown>;
  old: Record<string, unknown>;
}

const REOPEN_DELAY_MS = 3000;

/**
 * Keeps a hook's copy of a hexmap table in step with the database. Returns the
 * function that stops it.
 *
 * Realtime only sends changes made while the page is connected. A sleeping laptop, a
 * phone in a pocket or a server restart drops the connection, and nothing replays what
 * was missed. So the table is loaded again each time the server confirms the
 * subscription, first time included, and each time the page comes back into view.
 *
 * `load` fetches the table and returns a function that puts the result in state, or
 * null if the fetch failed.
 */
export function liveTable(
  table: string,
  load: () => PromiseLike<(() => void) | null>,
  onChange: (change: RowChange) => void,
): () => void {
  let stopped = false;
  let loading = false;
  let outdated = false;
  let reopenTimer: ReturnType<typeof setTimeout> | undefined;

  async function reload() {
    // A change that lands during a fetch may be newer than what the fetch returns,
    // so that result is dropped and the table fetched again.
    outdated = true;
    if (loading) return;
    loading = true;
    try {
      while (outdated && !stopped) {
        outdated = false;
        const apply = await load();
        if (!outdated && !stopped) apply?.();
      }
    } catch (error) {
      console.warn(`Loading ${table} failed:`, error);
    } finally {
      loading = false;
    }
  }

  function open() {
    const channel = supabase
      .channel(`${table}-changes`)
      .on("postgres_changes", { event: "*", schema: "hexmap", table }, (payload) => {
        if (loading) outdated = true;
        onChange(payload as unknown as RowChange);
      })
      .on("system", {}, (message: { extension?: string; status?: string }) => {
        if (message.extension === "postgres_changes" && message.status === "ok") void reload();
      })
      .subscribe((status) => {
        // The client rejoins by itself after a lost connection, but not after the server
        // closes the channel, which it does when a sign-in token runs out.
        if (status !== "CLOSED" || stopped || channel !== current) return;
        clearTimeout(reopenTimer);
        reopenTimer = setTimeout(() => {
          current = open();
        }, REOPEN_DELAY_MS);
      });
    return channel;
  }

  const onVisible = () => {
    if (document.visibilityState === "visible") void reload();
  };

  void reload();
  let current: ReturnType<typeof open> | undefined;
  current = open();
  document.addEventListener("visibilitychange", onVisible);

  return () => {
    stopped = true;
    clearTimeout(reopenTimer);
    document.removeEventListener("visibilitychange", onVisible);
    if (current) void supabase.removeChannel(current);
  };
}

/** Puts a changed row into a list, by id. Safe to repeat for a row that's already there. */
export function applyChange<T extends { id: string }>(
  list: T[],
  change: RowChange,
  map: (row: Record<string, unknown>) => T,
): T[] {
  if (change.eventType === "DELETE") return list.filter((item) => item.id !== change.old.id);
  const item = map(change.new);
  return list.some((other) => other.id === item.id)
    ? list.map((other) => (other.id === item.id ? item : other))
    : [...list, item];
}
