import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { components } from '../../core/api/schema.gen';
import {
  ApiError,
  MUTATION_TIMEOUT_MS,
  unwrap,
} from '../../core/http/api-error';
import { PROTECTED_KEY, useApi } from '../../core/query/api-context';
import { useSingleFlightMutation } from '../../core/query/useSingleFlightMutation';

export type ReplayRequest =
  | { kind: 'event'; eventId: string; endpointId?: string }
  | {
      kind: 'batch';
      body: components['schemas']['ReplayDeadLettersDto'];
    };

const REPLAY_KEY = ['replay'];

/**
 * Both replay routes behind one mutation, so that only one replay runs at a
 * time, across pages: they share the backend's limit of requests.
 */
export function useReplay() {
  const { client, session } = useApi();
  const queryClient = useQueryClient();

  const isBusy = useIsMutating({ mutationKey: REPLAY_KEY }) > 0;
  // An outcome nobody is on the page to read goes to a toast.
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);

  const startedIn = useRef(0);
  const mutation = useSingleFlightMutation({
    mutationKey: REPLAY_KEY,
    mutationFn: (request: ReplayRequest) => {
      startedIn.current = session.visit();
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
    onSettled: (data, error) => {
      // Nothing from before a sign out is announced after it.
      if (!isShown.current && startedIn.current === session.visit()) {
        if (error) {
          const status = error instanceof ApiError ? error.status : null;
          // A refused request changed nothing, and a 429 has its own toast.
          if (status === null || status >= 500) {
            toast.error(
              'A replay failed. Some deliveries may have been reset to pending.',
            );
          } else if (status !== 429) {
            toast.error(`A replay failed. ${error.message}`);
          }
        } else if (data) {
          toast.success(
            `Replay finished. Queued again: ${String(data.replayed)}.`,
          );
        }
      }
      for (const key of ['events', 'dlq', 'metrics']) {
        void queryClient.invalidateQueries({ queryKey: [PROTECTED_KEY, key] });
      }
    },
  });

  return { ...mutation, isBusy };
}
