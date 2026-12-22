import { useState } from 'react';

interface QueryLike {
  data: unknown;
  error: Error | null;
  errorUpdateCount: number;
}

/**
 * TanStack Query clears `error` while it refetches a query that has no data,
 * which would swap the error for a loading state on every poll.
 */
export function useStickyError({
  data,
  error,
  errorUpdateCount,
}: QueryLike): Error | null {
  const [last, setLast] = useState<Error | null>(null);
  if (error && error !== last) setLast(error);

  if (error) return error;
  // A new query (another key, or after sign out) has not failed yet.
  return data === undefined && errorUpdateCount > 0 ? last : null;
}
