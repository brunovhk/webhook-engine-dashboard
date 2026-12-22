import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { unwrap } from '../../core/http/api-error';
import {
  PROTECTED_KEY,
  useApi,
  useCanQuery,
} from '../../core/query/api-context';
import { toQuery, type TimeWindow } from './time-window';

export const METRICS_INTERVAL_MS = 10_000;
export const EVENTS_INTERVAL_MS = 5000;
export const RECENT_EVENTS_LIMIT = 5;

// TanStack Query already stops interval polling while the tab is hidden.
const polling = (live: boolean, intervalMs: number) => ({
  refetchInterval: live ? intervalMs : (false as const),
  refetchOnWindowFocus: live,
  refetchOnReconnect: live,
});

export function useMetrics(window: TimeWindow, live: boolean) {
  const { client } = useApi();
  return useQuery({
    queryKey: [PROTECTED_KEY, 'metrics', window],
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/metrics/summary', {
          params: { query: toQuery(window) },
          signal,
        }),
      ),
    enabled: useCanQuery(),
    placeholderData: keepPreviousData,
    ...polling(live, METRICS_INTERVAL_MS),
  });
}

export function useRecentEvents(live: boolean) {
  const { client } = useApi();
  return useQuery({
    queryKey: [PROTECTED_KEY, 'events', 'recent'],
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/events', {
          params: { query: { limit: RECENT_EVENTS_LIMIT } },
          signal,
        }),
      ),
    enabled: useCanQuery(),
    ...polling(live, EVENTS_INTERVAL_MS),
  });
}
