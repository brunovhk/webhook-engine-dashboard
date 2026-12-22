export const LIVE_INTERVAL_MS = 5000;

// TanStack Query already stops interval polling while the tab is hidden.
export const polling = (live: boolean, intervalMs: number) => ({
  refetchInterval: live ? intervalMs : (false as const),
  refetchOnWindowFocus: live,
  refetchOnReconnect: live,
});
