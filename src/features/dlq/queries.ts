import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { unwrap } from '../../core/http/api-error';
import { PROTECTED_KEY, useApi } from '../../core/query/api-context';
import { LIVE_INTERVAL_MS, polling } from '../../core/query/polling';

export interface DeadLetterFilters {
  endpointId?: string;
  eventType?: string;
}

export const DLQ_PAGE_SIZE = 20;

export function useDeadLetters(
  filters: DeadLetterFilters,
  page: number,
  live: boolean,
) {
  const { client } = useApi();
  return useQuery({
    queryKey: [PROTECTED_KEY, 'dlq', 'list', filters, page],
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/dlq', {
          params: { query: { ...filters, page, limit: DLQ_PAGE_SIZE } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    // Replays that fail again come back.
    ...polling(live, LIVE_INTERVAL_MS),
  });
}

/** How many dead letters match, for the batch replay. */
export function useDeadLetterCount(filters: DeadLetterFilters) {
  const { client } = useApi();
  return useQuery({
    queryKey: [PROTECTED_KEY, 'dlq', 'count', filters],
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/dlq', {
          params: { query: { ...filters, limit: 1 } },
          signal,
        }),
      ),
    select: (list) => list.meta.total,
  });
}
