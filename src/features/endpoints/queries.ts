import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { components } from '../../core/api/schema.gen';
import {
  MUTATION_TIMEOUT_MS,
  toApiError,
  unwrap,
} from '../../core/http/api-error';
import { PROTECTED_KEY, useApi } from '../../core/query/api-context';
import { useSingleFlightMutation } from '../../core/query/useSingleFlightMutation';

type CreateBody = components['schemas']['CreateEndpointDto'];
type UpdateBody = components['schemas']['UpdateEndpointDto'];

export const PAGE_SIZE = 20;

/*
 * Mutation callbacks do not return the invalidation: the mutation would stay
 * pending until the refetches end, and those have no timeout.
 */

const ENDPOINTS = [PROTECTED_KEY, 'endpoints'] as const;
const listKey = (page: number) => [...ENDPOINTS, 'list', page] as const;
const detailKey = (id: string) => [...ENDPOINTS, 'detail', id] as const;

export function useEndpoints(page: number) {
  const { client } = useApi();
  return useQuery({
    queryKey: listKey(page),
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/endpoints', {
          params: { query: { page, limit: PAGE_SIZE } },
          signal,
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** Enough endpoints to fill a filter. */
export function useEndpointOptions() {
  const { client } = useApi();
  return useQuery({
    queryKey: [...ENDPOINTS, 'list', 'options'],
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/endpoints', {
          params: { query: { limit: 100 } },
          signal,
        }),
      ),
    staleTime: 60_000,
  });
}

export function useEndpoint(id: string, { fresh = false } = {}) {
  const { client } = useApi();
  return useQuery({
    queryKey: detailKey(id),
    queryFn: ({ signal }) =>
      unwrap(
        client.GET('/endpoints/{id}', { params: { path: { id } }, signal }),
      ),
    ...(fresh && { refetchOnMount: 'always' as const }),
  });
}

/*
 * Responses that carry a signing secret hand it to `onSecret` and return only
 * the public endpoint, so the secret never enters the TanStack cache.
 */

export function useCreateEndpoint(
  onSecret: (secret: string, endpointId: string) => void,
) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useSingleFlightMutation({
    mutationFn: async (body: CreateBody) => {
      const { secret, ...endpoint } = await unwrap(
        client.POST('/endpoints', {
          body,
          signal: AbortSignal.timeout(MUTATION_TIMEOUT_MS),
        }),
      );
      onSecret(secret, endpoint.id);
      return endpoint;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ENDPOINTS });
    },
  });
}

export function useRotateSecret(
  id: string,
  onSecret: (secret: string) => void,
) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useSingleFlightMutation({
    mutationFn: async (gracePeriodSeconds: number) => {
      const { secret, ...endpoint } = await unwrap(
        client.POST('/endpoints/{id}/rotate-secret', {
          params: { path: { id } },
          body: { gracePeriodSeconds },
          signal: AbortSignal.timeout(MUTATION_TIMEOUT_MS),
        }),
      );
      onSecret(secret);
      return endpoint;
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ENDPOINTS });
    },
  });
}

export function useUpdateEndpoint(id: string) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useSingleFlightMutation({
    mutationFn: (body: UpdateBody) =>
      unwrap(
        client.PATCH('/endpoints/{id}', {
          params: { path: { id } },
          body,
          signal: AbortSignal.timeout(MUTATION_TIMEOUT_MS),
        }),
      ),
    onSuccess: (endpoint) => {
      queryClient.setQueryData(detailKey(id), endpoint);
      void queryClient.invalidateQueries({ queryKey: ENDPOINTS });
    },
  });
}

/** Drops a deleted endpoint, so that going back cannot show it as alive. */
export function useForgetEndpoint(id: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.removeQueries({ queryKey: detailKey(id) });
  };
}

export function useDeleteEndpoint(id: string) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useSingleFlightMutation({
    mutationFn: async () => {
      // 204 has no body, so `unwrap` does not apply.
      const { error, response } = await client.DELETE('/endpoints/{id}', {
        params: { path: { id } },
        signal: AbortSignal.timeout(MUTATION_TIMEOUT_MS),
      });
      if (!response.ok) throw toApiError(response, error);
    },
    // Only the lists: refetching the deleted endpoint would answer 404.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [...ENDPOINTS, 'list'] });
    },
  });
}
