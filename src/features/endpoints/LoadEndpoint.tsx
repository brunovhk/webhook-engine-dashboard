import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { components } from '../../core/api/schema.gen';
import { ApiError } from '../../core/http/api-error';
import { useStickyError } from '../../shared/lib/useStickyError';
import { EmptyState, ErrorState, Skeleton } from '../../shared/ui/feedback';
import { useEndpoint } from './queries';

type Endpoint = components['schemas']['EndpointResponseDto'];

/** Loading, missing and failed states of the pages about one endpoint. */
export function LoadEndpoint({
  id,
  fresh = false,
  children,
}: {
  id: string;
  /** Wait for an answer newer than the cache, as a form to edit needs. */
  fresh?: boolean;
  children: (endpoint: Endpoint) => ReactNode;
}) {
  const query = useEndpoint(id, { fresh });
  const error = useStickyError(query);
  // Latched: a later failure must not throw away what is being typed.
  const [isRead, setRead] = useState(false);
  if (!isRead && query.isFetchedAfterMount && !query.error) setRead(true);

  // 400 is the answer to an id that is not a UUID.
  if (error instanceof ApiError && [400, 404].includes(error.status)) {
    return (
      <>
        <EmptyState message="This endpoint does not exist or was deleted." />
        <Link to="/endpoints" className="block text-center underline">
          Back to endpoints
        </Link>
      </>
    );
  }
  if (query.data && (!fresh || isRead)) return children(query.data);
  if (error) {
    return (
      <ErrorState
        message={`Could not load the endpoint. ${error.message}`}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return (
    <div role="status" aria-label="Loading endpoint">
      <Skeleton className="h-64" />
    </div>
  );
}
