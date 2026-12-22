import { useQueryClient } from '@tanstack/react-query';
import type { components } from '../../core/api/schema.gen';
import { MUTATION_TIMEOUT_MS, toApiError } from '../../core/http/api-error';
import { PROTECTED_KEY, useApi } from '../../core/query/api-context';
import { useSingleFlightMutation } from '../../core/query/useSingleFlightMutation';

interface SendEventInput {
  body: components['schemas']['CreateEventDto'];
  idempotencyKey: string;
}

export function useSendEvent() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  return useSingleFlightMutation({
    mutationFn: async ({ body, idempotencyKey }: SendEventInput) => {
      const { data, error, response } = await client.POST('/events', {
        params: {
          header: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
        },
        body,
        signal: AbortSignal.timeout(MUTATION_TIMEOUT_MS),
      });
      if (!response.ok || !data) throw toApiError(response, error);
      return {
        event: data,
        replayed: response.headers.get('Idempotent-Replayed') === 'true',
      };
    },
    // Not returned: the form must not wait for the refetches.
    onSuccess: () => {
      for (const key of ['events', 'metrics']) {
        void queryClient.invalidateQueries({ queryKey: [PROTECTED_KEY, key] });
      }
    },
  });
}
