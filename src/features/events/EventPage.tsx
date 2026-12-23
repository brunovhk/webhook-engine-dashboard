import { RefreshCw, RotateCcw } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '../../shared/ui/PageHeader';
import { useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { z } from 'zod';
import { ApiError } from '../../core/http/api-error';
import { formatDate } from '../../shared/lib/dates';
import { readPage } from '../../shared/lib/page';
import { useStickyError } from '../../shared/lib/useStickyError';
import { Button } from '../../shared/ui/Button';
import { CopyButton } from '../../shared/ui/CopyButton';
import { DeliveryStatusBadge } from '../../shared/ui/DeliveryStatusBadge';
import { EventStatusBadge } from '../../shared/ui/EventStatusBadge';
import { EmptyState, ErrorState, Skeleton } from '../../shared/ui/feedback';
import { EmptyPage, Pagination } from '../../shared/ui/Pagination';
import { useEndpointOptions } from '../endpoints/queries';
import { ReplayFeedback } from '../replay/ReplayFeedback';
import { useReplay } from '../replay/useReplay';
import { AttemptTimeline } from './AttemptTimeline';
import { useEventInspection } from './queries';

type Inspection = NonNullable<ReturnType<typeof useEventInspection>['data']>;

const listState = z.object({ search: z.string() });

interface InspectorProps {
  data: Inspection;
  page: number;
  replay: ReturnType<typeof useReplay>;
  onRetry: () => void;
}

function Inspector({ data, page, replay, onRetry }: InspectorProps) {
  const [, setParams] = useSearchParams();
  const state = listState.safeParse(useLocation().state).data;
  const endpoints = useEndpointOptions().data?.data ?? [];
  const { event, attempts, deliveries, status, statusFailed, meta } = data;
  const payload = JSON.stringify(event.payload, null, 2);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastPage = Math.max(meta.totalPages, 1);

  const urlOf = (endpointId: string) =>
    attempts.find((attempt) => attempt.endpointId === endpointId)
      ?.endpointUrl ??
    endpoints.find((endpoint) => endpoint.id === endpointId)?.url ??
    `Endpoint ${endpointId.slice(0, 8)}`;
  const isReplayable = (value: string) =>
    value === 'FAILED' || value === 'DEAD_LETTERED';
  // Without the delivery statuses, the event status is all there is to go by.
  const canReplay = deliveries
    ? deliveries.some((delivery) => isReplayable(delivery.status))
    : status === 'FAILED' || status === 'PARTIALLY_FAILED';

  const send = (endpointId?: string) => {
    replay.mutate({ kind: 'event', eventId: event.id, endpointId });
  };
  const goTo = (next: number) => {
    setParams(next === 1 ? {} : { page: String(next) }, {
      replace: true,
      // Keeps the way back to the filtered list.
      state,
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <h2 className="text-lg font-semibold break-all">{event.eventType}</h2>
        <EventStatusBadge status={status} />
        <time dateTime={event.createdAt} className="text-slate-600">
          {formatDate(event.createdAt)}
        </time>
        {event.idempotencyKey !== null && (
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium break-all">
            Idempotency-Key: {event.idempotencyKey}
          </span>
        )}
      </div>
      <p className="font-mono text-xs break-all text-slate-600">{event.id}</p>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Payload</h3>
          <CopyButton text={payload} label="Copy payload" />
        </div>
        <pre
          tabIndex={0}
          className="mt-2 max-h-72 overflow-auto rounded-md bg-slate-100 p-3 text-xs"
        >
          {payload}
        </pre>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 ref={heading} tabIndex={-1} className="font-semibold">
            Deliveries
          </h3>
          {canReplay && (
            <Button
              aria-disabled={replay.isBusy}
              onClick={() => {
                send();
              }}
            >
              <RotateCcw aria-hidden="true" />
              {replay.isBusy ? 'Replaying…' : 'Replay all failed'}
            </Button>
          )}
        </div>
        <ReplayFeedback data={replay.data} error={replay.error}>
          {replay.data && replay.data.replayed > 0 && (
            <p>
              {page === lastPage ? (
                'New attempts appear in the timeline below as they finish.'
              ) : (
                <>
                  New attempts appear once they finish, on the{' '}
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      goTo(lastPage);
                    }}
                  >
                    last page of attempts
                  </button>
                  .
                </>
              )}
            </p>
          )}
        </ReplayFeedback>
        {(statusFailed || deliveries === null) && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {deliveries === null
              ? 'The status of each delivery is unavailable.'
              : 'The statuses below may be out of date.'}
            <Button
              onClick={() => {
                // The button goes away once the statuses load.
                heading.current?.focus();
                onRetry();
              }}
            >
              <RefreshCw aria-hidden="true" />
              Reload statuses
            </Button>
          </p>
        )}
        {deliveries?.length === 0 && (
          <EmptyState message="No endpoint was subscribed to this event." />
        )}
        {deliveries && deliveries.length > 0 && (
          <ul aria-label="Deliveries" className="divide-y divide-slate-100">
            {deliveries.map((delivery) => (
              <li
                key={delivery.endpointId}
                className="flex flex-wrap items-center gap-2 py-2 text-sm"
              >
                <Link
                  to={`/endpoints/${delivery.endpointId}`}
                  className="mr-auto min-w-0 link break-all"
                >
                  {urlOf(delivery.endpointId)}
                </Link>
                <span className="text-slate-600">
                  {delivery.attemptCount}{' '}
                  {delivery.attemptCount === 1 ? 'attempt' : 'attempts'}
                </span>
                <DeliveryStatusBadge status={delivery.status} />
                {isReplayable(delivery.status) && (
                  <Button
                    aria-disabled={replay.isBusy}
                    aria-label={`Replay to ${urlOf(delivery.endpointId)}`}
                    onClick={() => {
                      send(delivery.endpointId);
                    }}
                  >
                    <RotateCcw aria-hidden="true" />
                    Replay
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-semibold">Attempt timeline</h3>
        {meta.page !== page && (
          <p className="text-sm text-slate-600">
            Showing page {meta.page}; page {page} has not loaded.
          </p>
        )}
        {attempts.length === 0 ? (
          <EmptyPage
            total={meta.total}
            message="No attempt has finished yet."
            onFirstPage={() => {
              goTo(1);
            }}
          />
        ) : (
          <AttemptTimeline attempts={attempts} />
        )}
        <Pagination page={page} totalPages={meta.totalPages} onChange={goTo} />
      </section>
    </>
  );
}

/**
 * The last answer, completed with what an earlier one knew: a page or a status
 * lookup that fails must not empty the screen.
 */
function useLastInspection(latest: Inspection | undefined) {
  const [seen, setSeen] = useState<{ source: Inspection; view: Inspection }>();
  if (latest && latest !== seen?.source) {
    const known = seen?.view;
    const view =
      latest.deliveries === null && known?.deliveries
        ? { ...latest, deliveries: known.deliveries }
        : latest;
    setSeen({ source: latest, view });
  }
  return seen?.view;
}

function LoadEvent({ id }: { id: string }) {
  const [params] = useSearchParams();
  const page = readPage(params);
  const query = useEventInspection(id, page);
  const error = useStickyError(query);
  const data = useLastInspection(query.data);
  // Here, so that the outcome outlives a failure to load.
  const replay = useReplay();
  const retry = () => void query.refetch();

  // 400 is the answer to an id that is not a UUID.
  if (error instanceof ApiError && [400, 404].includes(error.status)) {
    return <EmptyState message="This event does not exist." />;
  }
  return (
    <>
      {error && (
        <ErrorState
          message={`Could not load the event. ${error.message}`}
          onRetry={retry}
        />
      )}
      {!data && !error && (
        <div role="status" aria-label="Loading event">
          <Skeleton className="h-64" />
        </div>
      )}
      {data && (
        <Inspector data={data} page={page} replay={replay} onRetry={retry} />
      )}
    </>
  );
}

export function EventPage() {
  const { id = '' } = useParams();
  const state = listState.safeParse(useLocation().state);
  const search = state.success ? state.data.search : '';

  return (
    <div className="space-y-4">
      <title>Event · Webhook Engine</title>
      <PageHeader title="Event">
        <Link
          to={{ pathname: '/events', search }}
          className="inline-flex items-center gap-1 text-sm link"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          All events
        </Link>
      </PageHeader>
      <LoadEvent key={id} id={id} />
    </div>
  );
}
