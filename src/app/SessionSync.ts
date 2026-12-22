import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { SessionMessage } from '../core/http/session-manager';
import { PROTECTED_KEY, useApi } from '../core/query/api-context';

export const SESSION_CHANNEL = 'webhook-engine-session';

const isSessionMessage = (value: unknown): value is SessionMessage =>
  value === 'signing-out' ||
  value === 'signed-out' ||
  value === 'sign-out-failed';

/** Keeps cached data, feedback and other tabs in step with the session. */
export function SessionSync({
  onRateLimited,
}: {
  onRateLimited: (retryAfterSeconds: number) => void;
}) {
  const { session } = useApi();
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = new BroadcastChannel(SESSION_CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (isSessionMessage(event.data)) session.receive(event.data);
    };
    const stop = session.onBroadcast((message) => {
      channel.postMessage(message);
    });
    return () => {
      stop();
      channel.close();
    };
  }, [session]);

  useEffect(() => {
    let needsRefresh = false;
    let wasOut = false;
    return session.subscribe(() => {
      const state = session.getState();
      const access = session.getAccess();
      const protectedQueries = { queryKey: [PROTECTED_KEY] };

      if (access.kind === 'out') {
        wasOut = true;
        needsRefresh = false;
        queryClient.removeQueries(protectedQueries);
      } else if (wasOut && access.kind === 'in') {
        // A mutation that outlived the sign out may have written since.
        wasOut = false;
        queryClient.removeQueries(protectedQueries);
      }

      if (state.status === 'rate-limited') {
        needsRefresh = true;
        const seconds = Math.ceil((state.retryAt - Date.now()) / 1000);
        // A limit restored after it lifted needs no toast.
        if (seconds > 0) onRateLimited(seconds);
      } else if (state.status === 'error' || state.status === 'unknown') {
        needsRefresh = true;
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
