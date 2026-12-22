import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '../http/api-error';

export interface QueryClientOptions {
  onRateLimited: (retryAfterSeconds: number) => void;
  retryDelayMs?: number;
}

export function createQueryClient({
  onRateLimited,
  retryDelayMs = 1000,
}: QueryClientOptions): QueryClient {
  const onError = (error: unknown) => {
    if (error instanceof ApiError && error.retryAfterSeconds !== undefined) {
      onRateLimited(error.retryAfterSeconds);
    }
  };

  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 5000,
        retryDelay: retryDelayMs,
        // A 4xx answer will not change by asking again.
        retry: (failures, error) =>
          failures < 1 && !(error instanceof ApiError && error.status < 500),
      },
      // The server may have applied a mutation before the failure.
      // `always`: offline, a mutation must fail now, not be sent later.
      mutations: { retry: false, networkMode: 'always' },
    },
  });
}
