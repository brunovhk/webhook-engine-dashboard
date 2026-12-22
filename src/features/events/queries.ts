import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { components } from '../../core/api/schema.gen';
import { unwrap } from '../../core/http/api-error';
import { PROTECTED_KEY, useApi } from '../../core/query/api-context';
import { LIVE_INTERVAL_MS, polling } from '../../core/query/polling';
import type { EventFilters, EventStatus } from './filters';

type Delivery = components['schemas']['DeliverySummaryDto'];

export const EVENTS_PAGE_SIZE = 20;
export const ATTEMPTS_PAGE_SIZE = 20;

export function useEvents(filters: EventFilters, page: number, live: boolean) {
  const { client } = useApi();
  return useQuery({
    queryKey: [PROTECTED_KEY, 'events', 'list', filters, page],
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/events', {
          params: { query: { ...filters, page, limit: EVENTS_PAGE_SIZE } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
    // Newest first: polling a later page would move rows under the reader.
    ...polling(live && page === 1, LIVE_INTERVAL_MS),
  });
}

const isUnfinished = (status: EventStatus) =>
  status === 'PENDING' || status === 'PROCESSING';

/**
 * An event, a page of its attempts and the status of its deliveries. There is
 * no route for one event, so the deliveries are read from the list, narrowed
 * to the exact creation time. One query for both, so polling cannot stop while
 * one of them is behind.
 */
export function useEventInspection(id: string, page: number) {
  const { client } = useApi();
  return useQuery({
    queryKey: [PROTECTED_KEY, 'events', 'inspect', id, page],
    queryFn: async ({ signal }) => {
      const history = await unwrap(
        client.GET('/events/{id}/attempts', {
          params: {
            path: { id },
            query: { page, limit: ATTEMPTS_PAGE_SIZE },
          },
          signal,
        }),
      );
      const { eventType, createdAt, status } = history.event;
      let deliveries: Delivery[] | null = null;
      let latestStatus = status;
      let statusFailed = false;
      try {
        const list = await unwrap(
          client.GET('/events', {
            params: {
              query: {
                eventType,
                from: createdAt,
                to: createdAt,
                limit: 100,
              },
            },
            signal,
          }),
        );
        const found = list.data.find((event) => event.id === id);
        if (found) {
          deliveries = found.deliveries;
          latestStatus = found.status;
        }
      } catch (error) {
        if (signal.aborted) throw error;
        // The attempts are still worth showing; polling tries again.
        statusFailed = true;
      }
      return {
        ...history,
        deliveries,
        status: latestStatus,
        statusFailed,
        isSettled:
          !statusFailed && !isUnfinished(status) && !isUnfinished(latestStatus),
      };
    },
    // Keeps the previous page of the same event while the next one loads.
    placeholderData: (previous, query) =>
      query?.queryKey[3] === id ? previous : undefined,
    refetchInterval: (query) =>
      query.state.data?.isSettled === false ? LIVE_INTERVAL_MS : false,
  });
}
