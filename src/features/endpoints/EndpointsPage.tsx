import { Link, useSearchParams } from 'react-router-dom';
import { useStickyError } from '../../shared/lib/useStickyError';
import { Button } from '../../shared/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../shared/ui/feedback';
import { RequireSession } from '../../shared/ui/RequireSession';
import { ActiveBadge, ReadOnlyBadge } from './EndpointStatus';
import { formatRateLimit } from './format';
import { useEndpoints } from './queries';

const MAX_PAGE = 1_000_000;
const COLUMNS = ['URL', 'Event types', 'Status', 'Timeout', 'Rate limit'];

function EndpointTable() {
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get('page'));
  // The backend rejects pages beyond its own maximum.
  const isPage =
    Number.isInteger(requested) && requested > 0 && requested <= MAX_PAGE;
  const page = isPage ? requested : 1;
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
        <>
          <EmptyState
            message={
              data.meta.total === 0
                ? 'No endpoints yet.'
                : 'There are no endpoints on this page.'
            }
          />
          {data.meta.total > 0 && (
            <div className="text-center">
              <Button
                onClick={() => {
                  goTo(1);
                }}
              >
                First page
              </Button>
            </div>
          )}
        </>
      )}
      {data && data.data.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Webhook endpoints</caption>
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                {COLUMNS.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="px-3 py-2 font-medium"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.data.map((endpoint) => (
                <tr key={endpoint.id}>
                  <th scope="row" className="px-3 py-2 font-normal">
                    <Link
                      to={`/endpoints/${endpoint.id}`}
                      className="break-all text-indigo-700 underline"
                    >
                      {endpoint.url}
                    </Link>
                    {endpoint.isProtectedDemo && (
                      <span className="ml-2">
                        <ReadOnlyBadge />
                      </span>
                    )}
                  </th>
                  <td className="px-3 py-2">
                    {endpoint.eventTypes.join(', ')}
                  </td>
                  <td className="px-3 py-2">
                    <ActiveBadge isActive={endpoint.isActive} />
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {endpoint.timeoutMs} ms
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {formatRateLimit(endpoint)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.meta.totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center gap-3">
          <Button
            aria-disabled={page <= 1}
            onClick={() => {
              if (page > 1) goTo(page - 1);
            }}
          >
            Previous
          </Button>
          <span className="text-sm text-slate-600">
            Page {page} of {data.meta.totalPages}
          </span>
          <Button
            aria-disabled={page >= data.meta.totalPages}
            onClick={() => {
              if (page < data.meta.totalPages) goTo(page + 1);
            }}
          >
            Next
          </Button>
        </nav>
      )}
    </>
  );
}

export function EndpointsPage() {
  return (
    <div className="space-y-4">
      <title>Endpoints · Webhook Engine</title>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">
          Endpoints
        </h1>
        <Link
          to="/endpoints/new"
          className="rounded-md bg-indigo-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-800"
        >
          New endpoint
        </Link>
      </div>
      <RequireSession>
        <EndpointTable />
      </RequireSession>
    </div>
  );
}
