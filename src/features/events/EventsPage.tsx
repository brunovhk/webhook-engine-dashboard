import { DataTable } from '../../shared/ui/DataTable';
import { PageHeader } from '../../shared/ui/PageHeader';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatDate } from '../../shared/lib/dates';
import { readPage } from '../../shared/lib/page';
import { isSameSearch } from '../../shared/lib/sameSearch';
import { useStickyError } from '../../shared/lib/useStickyError';
import { EventStatusBadge } from '../../shared/ui/EventStatusBadge';
import { ErrorState, Skeleton } from '../../shared/ui/feedback';
import { LiveToggle } from '../../shared/ui/LiveToggle';
import { EmptyPage, Pagination } from '../../shared/ui/Pagination';
import { EventFilterForm } from './EventFilterForm';
import { readFilters } from './filters';
import { useEvents } from './queries';

const COLUMNS = ['Event', 'Status', 'Deliveries', 'Created'];

function EventStream({ live }: { live: boolean }) {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const page = readPage(params);
  const query = useEvents(filters, page, live);
  const error = useStickyError(query);
  const { data } = query;
  const isFiltered = Object.keys(filters).length > 0;

  const goTo = (next: number) => {
    const search = new URLSearchParams(params);
    if (next === 1) search.delete('page');
    else search.set('page', String(next));
    setParams(search);
  };

  return (
    <>
      <EventFilterForm
        filters={filters}
        onApply={(next) => {
          setParams(next, { replace: isSameSearch(params, next) });
        }}
      />
      {live && page > 1 && (
        <p className="text-sm text-slate-600">
          Live updates run on the first page only.
        </p>
      )}
      {error && (
        <ErrorState
          message={`Could not load events. ${error.message}`}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isPending && !error && (
        <div role="status" aria-label="Loading events">
          <Skeleton className="h-64" />
        </div>
      )}
      {data?.data.length === 0 && (
        <EmptyPage
          total={data.meta.total}
          message={isFiltered ? 'No event matches.' : 'No events yet.'}
          onFirstPage={() => {
            goTo(1);
          }}
        />
      )}
      {data && data.data.length > 0 && (
        <DataTable
          caption="Events"
          columns={COLUMNS}
          busy={query.isPlaceholderData}
        >
          {data.data.map((event) => (
            <tr key={event.id}>
              <th scope="row" className="font-normal">
                <Link
                  to={`/events/${event.id}`}
                  state={{ search: params.toString() }}
                  className="font-mono link"
                >
                  {event.eventType}
                </Link>
                <span className="block font-mono text-xs text-slate-600">
                  {event.id.slice(0, 8)}
                </span>
              </th>
              <td>
                <EventStatusBadge status={event.status} />
              </td>
              <td>{event.deliveries.length}</td>
              <td className="whitespace-nowrap">
                <time dateTime={event.createdAt}>
                  {formatDate(event.createdAt)}
                </time>
              </td>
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

export function EventsPage() {
  const [live, setLive] = useState(true);

  return (
    <div className="space-y-4">
      <title>Events · Webhook Engine</title>
      <PageHeader
        title="Events"
        description="Every event received, with how its deliveries went."
      >
        <LiveToggle live={live} onChange={setLive} />
      </PageHeader>
      <EventStream live={live} />
    </div>
  );
}
