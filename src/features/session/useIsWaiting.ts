import { useEffect, useState } from 'react';
import type { SessionState } from '../../core/http/session-manager';

/** Whether a rate limit still forbids asking for a new session. */
export function useIsWaiting(state: SessionState): boolean {
  const retryAt = state.status === 'rate-limited' ? state.retryAt : null;
  const [elapsed, setElapsed] = useState<number | null>(null);

  useEffect(() => {
    if (retryAt === null) return;
    const timer = setTimeout(() => {
      setElapsed(retryAt);
    }, retryAt - Date.now());
    return () => {
      clearTimeout(timer);
    };
  }, [retryAt]);

  return retryAt !== null && retryAt !== elapsed;
}
