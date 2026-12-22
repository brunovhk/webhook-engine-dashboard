import { useQuery } from '@tanstack/react-query';
import type { components } from '../../core/api/schema.gen';
import { useApi } from '../../core/query/api-context';

type Health = components['schemas']['HealthResponseDto'];

export const HEALTH_INTERVAL_MS = 15_000;
/** Above the backend's own 2 s dependency probe timeout. */
const HEALTH_TIMEOUT_MS = 5000;

function isHealth(body: unknown): body is Health {
  return (
    typeof body === 'object' &&
    body !== null &&
    'status' in body &&
    'checks' in body &&
    typeof body.checks === 'object' &&
    body.checks !== null
  );
}

export type BackendStatus = 'checking' | 'ok' | 'degraded' | 'unreachable';

export function useHealth() {
  const { publicClient } = useApi();
  const query = useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => {
      const { data, error, response } = await publicClient.GET('/health', {
        signal: AbortSignal.any([
          signal,
          AbortSignal.timeout(HEALTH_TIMEOUT_MS),
        ]),
      });
      // A degraded backend answers 503 with the same body, which arrives as
      // `error`. Anything else, such as the proxy's empty 502, is a failure.
      const body: unknown = data ?? error;
      if ([200, 503].includes(response.status) && isHealth(body)) return body;
      throw new Error('Health check failed');
    },
    refetchInterval: HEALTH_INTERVAL_MS,
    retry: false,
    // The browser's offline flag must not freeze the last known status.
    networkMode: 'always',
  });

  // A failed refetch keeps the previous data, so the error wins.
  let status: BackendStatus = 'checking';
  const refetchingAfterFailure =
    query.data === undefined && query.errorUpdateCount > 0;
  if (query.isError || refetchingAfterFailure) status = 'unreachable';
  else if (query.data) {
    status = query.data.status === 'ok' ? 'ok' : 'degraded';
  }

  return { status, checks: query.data?.checks };
}
