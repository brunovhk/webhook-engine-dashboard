import { buttonClass } from '../../shared/ui/button-class';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Plus } from 'lucide-react';
import { DataTable } from '../../shared/ui/DataTable';
import { Link, useSearchParams } from 'react-router-dom';
import { readPage } from '../../shared/lib/page';
import { useStickyError } from '../../shared/lib/useStickyError';
import { ErrorState, Skeleton } from '../../shared/ui/feedback';
import { EmptyPage, Pagination } from '../../shared/ui/Pagination';
import { ActiveBadge, ReadOnlyBadge } from './EndpointStatus';
import { formatRateLimit } from './format';
import { useEndpoints } from './queries';

const COLUMNS = ['URL', 'Event types', 'Status', 'Timeout', 'Rate limit'];

function EndpointTable() {
  const [params, setParams] = useSearchParams();
  const page = readPage(params);
  const query = useEndpoints(page);
  const error = useStickyError(query);
  const { data } = query;

  const goTo = (next: number) => {
    setParams(next === 1 ? {} : { page: String(next) });
  };

  return (
    <>
      {error && (
        <ErrorState
          message={`Could not load endpoints. ${error.message}`}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isPending && !error && (
        <div role="status" aria-label="Loading endpoints">
          <Skeleton className="h-64" />
        </div>
      )}
      {data?.data.length === 0 && (
        <EmptyPage
          total={data.meta.total}
          message="No endpoints yet."
          onFirstPage={() => {
            goTo(1);
          }}
        />
      )}
      {data && data.data.length > 0 && (
        <DataTable caption="Webhook endpoints" columns={COLUMNS}>
          {data.data.map((endpoint) => (
            <tr key={endpoint.id}>
              <th scope="row" className="font-normal">
                <Link
                  to={`/endpoints/${endpoint.id}`}
                  className="link break-all"
                >
                  {endpoint.url}
                </Link>
                {endpoint.isProtectedDemo && (
                  <span className="ml-2">
                    <ReadOnlyBadge />
                  </span>
                )}
              </th>
              <td>{endpoint.eventTypes.join(', ')}</td>
              <td>
                <ActiveBadge isActive={endpoint.isActive} />
              </td>
              <td className="whitespace-nowrap">{endpoint.timeoutMs} ms</td>
              <td className="whitespace-nowrap">{formatRateLimit(endpoint)}</td>
            </tr>
          ))}
        </DataTable>
      )}
      {data && (
        <Pagination
          page={page}
          totalPages={data.meta.totalPages}
          onChange={goTo}
        />
      )}
    </>
  );
}

export function EndpointsPage() {
  return (
    <div className="space-y-4">
      <title>Endpoints · Webhook Engine</title>
      <PageHeader
        title="Endpoints"
        description="Where your events are delivered."
      >
        <Link to="/endpoints/new" className={buttonClass('primary')}>
          <Plus aria-hidden="true" />
          New endpoint
        </Link>
      </PageHeader>
      <EndpointTable />
    </div>
  );
}
