import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { PROTECTED_KEY, useApi } from '../core/query/api-context';

/** Keeps cached data and feedback in step with the session. */
export function SessionSync({
  onRateLimited,
}: {
  onRateLimited: (retryAfterSeconds: number) => void;
}) {
  const { session } = useApi();
  const queryClient = useQueryClient();

  useEffect(() => {
    let needsRefresh = false;
    return session.subscribe(() => {
      const state = session.getState();
      const protectedQueries = { queryKey: [PROTECTED_KEY] };

      if (state.status === 'rate-limited') {
        needsRefresh = true;
        onRateLimited(Math.ceil((state.retryAt - Date.now()) / 1000));
      } else if (state.status === 'error' || state.status === 'unknown') {
        needsRefresh = true;
      } else if (state.status === 'signed-out') {
        void queryClient.cancelQueries(protectedQueries);
        queryClient.removeQueries(protectedQueries);
        needsRefresh = false;
      } else if (state.status === 'active' && needsRefresh) {
        needsRefresh = false;
        // Keep requests already waiting on this renewal instead of restarting.
        void queryClient.invalidateQueries(protectedQueries, {
          cancelRefetch: false,
        });
      }
    });
  }, [session, queryClient, onRateLimited]);

  return null;
}
