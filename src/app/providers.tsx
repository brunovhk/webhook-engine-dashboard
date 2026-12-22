import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { useEffect, useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { createApi } from '../core/http/api-client';
import { ApiContext } from '../core/query/api-context';
import { createQueryClient } from '../core/query/query-client';
import { createRateLimitNotifier } from '../core/query/rate-limit-notifier';
import { SessionSync } from './SessionSync';

interface AppProvidersProps {
  children: ReactNode;
  queryRetryDelayMs?: number;
}

export function AppProviders({
  children,
  queryRetryDelayMs,
}: AppProvidersProps) {
  const [api] = useState(createApi);
  const [notifier] = useState(createRateLimitNotifier);
  const [queryClient] = useState(() =>
    createQueryClient({
      onRateLimited: notifier.notify,
      retryDelayMs: queryRetryDelayMs,
    }),
  );
  useEffect(() => notifier.stop, [notifier]);

  return (
    <ApiContext value={api}>
      <QueryClientProvider client={queryClient}>
        <SessionSync onRateLimited={notifier.notify} />
        {children}
        <Toaster position="top-right" richColors closeButton />
        {import.meta.env.DEV && (
          <ReactQueryDevtools buttonPosition="bottom-left" />
        )}
      </QueryClientProvider>
    </ApiContext>
  );
}
