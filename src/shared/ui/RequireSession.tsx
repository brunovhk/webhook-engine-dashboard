import type { ReactNode } from 'react';
import { useCanQuery } from '../../core/query/api-context';
import { EmptyState } from './feedback';

/**
 * Mounts its children only with a session, so that nothing they remember
 * outlives a sign out.
 */
export function RequireSession({ children }: { children: ReactNode }) {
  return useCanQuery() ? (
    children
  ) : (
    <EmptyState message="There is no data to show without a demo session." />
  );
}
