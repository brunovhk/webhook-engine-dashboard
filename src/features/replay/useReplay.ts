import { useQueryClient } from '@tanstack/react-query';
import type { components } from '../../core/api/schema.gen';
import { MUTATION_TIMEOUT_MS, unwrap } from '../../core/http/api-error';
import { PROTECTED_KEY, useApi } from '../../core/query/api-context';
import { useSingleFlightMutation } from '../../core/query/useSingleFlightMutation';

export type ReplayRequest =
  | { kind: 'event'; eventId: string; endpointId?: string }
  | {
      kind: 'batch';
      body: components['schemas']['ReplayDeadLettersDto'];
    };

/**
 * Both replay routes behind one mutation, so that only one replay runs at a
 * time: they share the backend's limit of requests.
 */
export function useReplay() {
  const { client } = useApi();
  const queryClient = useQueryClient();

  return useSingleFlightMutation({
    mutationFn: (request: ReplayRequest) => {
      const signal = AbortSignal.timeout(MUTATION_TIMEOUT_MS);
      if (request.kind === 'batch') {
        return unwrap(
          client.POST('/dlq/replay', { body: request.body, signal }),
        );
      }
      const { eventId, endpointId } = request;
      return unwrap(
        client.POST('/events/{id}/replay', {
          params: { path: { id: eventId } },
          body: endpointId ? { endpointId } : {},
          signal,
        }),
      );
    },
    // Also after a failure, which may have replayed part of a batch. Not
    // returned: the result must not wait for the refetches.
    onSettled: () => {
      for (const key of ['events', 'dlq', 'metrics']) {
        void queryClient.invalidateQueries({ queryKey: [PROTECTED_KEY, key] });
      }
    },
  });
}
