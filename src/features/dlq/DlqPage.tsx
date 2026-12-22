import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import type { components } from '../../core/api/schema.gen';
import { formatDate } from '../../shared/lib/dates';
import { readPage } from '../../shared/lib/page';
import { isSameSearch } from '../../shared/lib/sameSearch';
import { useStickyError } from '../../shared/lib/useStickyError';
import { Button } from '../../shared/ui/Button';
import { ErrorState, Skeleton } from '../../shared/ui/feedback';
import { Field } from '../../shared/ui/Field';
import { LiveToggle } from '../../shared/ui/LiveToggle';
import { EmptyPage, Pagination } from '../../shared/ui/Pagination';
import { RequireSession } from '../../shared/ui/RequireSession';
import { EndpointSelect } from '../endpoints/EndpointSelect';
import { readFilters } from '../events/filters';
import { ReplayFeedback } from '../replay/ReplayFeedback';
import { useReplay } from '../replay/useReplay';
import { BatchReplayDialog } from './BatchReplayDialog';
import { useDeadLetters, type DeadLetterFilters } from './queries';

type DeadLetter = components['schemas']['DeadLetterDto'];

const COLUMNS = [
  'Event',
  'Endpoint',
  'Attempts',
  'Failure',
  'Last attempt',
  'Dead-lettered',
  'Actions',
];

const schema = z.object({
  endpointId: z.string(),
  eventType: z.string().trim().max(128, 'At most 128 characters'),
});

function FilterForm({
  filters,
  onApply,
}: {
  filters: DeadLetterFilters;
  onApply: (params: Record<string, string>) => void;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    values: {
      endpointId: filters.endpointId ?? '',
      eventType: filters.eventType ?? '',
    },
  });

  return (
    <form
      noValidate
      aria-label="Filters"
      className="grid gap-3 sm:grid-cols-3"
      onSubmit={(event) =>
        void handleSubmit((values) => {
          onApply(
            Object.fromEntries(
              Object.entries(values).filter(([, value]) => value !== ''),
            ),
          );
        })(event)
      }
    >
      <Field label="Endpoint">
        {(props) => (
          <EndpointSelect
            selected={filters.endpointId ?? ''}
            {...props}
            {...register('endpointId')}
          />
        )}
      </Field>
      <Field label="Event type" error={errors.eventType?.message}>
        {(props) => <input {...props} {...register('eventType')} />}
      </Field>
      <div className="flex items-end gap-2">
        <Button type="submit">Apply filters</Button>
        <Button
          onClick={() => {
            reset({ endpointId: '', eventType: '' });
            onApply({});
          }}
        >
          Clear
        </Button>
      </div>
    </form>
  );
}

function lastAttempt({ lastAttempt: attempt }: DeadLetter): string {
  if (!attempt) return 'None';
  const status =
    attempt.httpStatusCode === null
      ? 'No response'
      : `HTTP ${String(attempt.httpStatusCode)}`;
  return attempt.latencyMs === null
    ? status
    : `${status} · ${String(attempt.latencyMs)} ms`;
}

function DeadLetters({ live }: { live: boolean }) {
  const [params, setParams] = useSearchParams();
  const { endpointId, eventType } = readFilters(params);
  const filters = {
    ...(endpointId && { endpointId }),
    ...(eventType && { eventType }),
  };
  const page = readPage(params);
  const query = useDeadLetters(filters, page, live);
  const error = useStickyError(query);
  const replay = useReplay();
  const [isBatchOpen, setBatchOpen] = useState(false);
  // The dialog shows the outcome of a batch, never that of a row.
  const isBatch = replay.variables?.kind === 'batch';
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
      <FilterForm
        filters={filters}
        onApply={(next) => {
          setParams(next, { replace: isSameSearch(params, next) });
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          Deliveries that failed because their endpoint is disabled are not
          listed here: replay them from the event.
        </p>
        <Button
          onClick={() => {
            // A running replay keeps its state.
            if (!replay.isBusy) replay.reset();
            setBatchOpen(true);
          }}
        >
          Batch replay
        </Button>
      </div>
      {!(isBatch && isBatchOpen) && (
        <ReplayFeedback
          data={replay.data}
          error={replay.error}
          isBatch={isBatch}
        />
      )}
      {error && (
        <ErrorState
          message={`Could not load the dead letter queue. ${error.message}`}
          onRetry={() => void query.refetch()}
        />
      )}
      {query.isPending && !error && (
        <div role="status" aria-label="Loading dead letters">
          <Skeleton className="h-64" />
        </div>
      )}
      {data?.data.length === 0 && (
        <EmptyPage
          total={data.meta.total}
          message={
            isFiltered ? 'No dead letter matches.' : 'No dead letters. 🎉'
          }
          onFirstPage={() => {
            goTo(1);
          }}
        />
      )}
      {data && data.data.length > 0 && (
        <div
          aria-busy={query.isPlaceholderData}
          className="overflow-x-auto rounded-lg border border-slate-200 bg-white aria-busy:opacity-60"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Dead-lettered deliveries</caption>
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
              {data.data.map((letter) => (
                <tr key={letter.deliveryId}>
                  <th scope="row" className="px-3 py-2 font-normal">
                    <Link
                      to={`/events/${letter.eventId}`}
                      className="text-indigo-700 underline"
                    >
                      {letter.eventType}
                    </Link>
                    <span className="block font-mono text-xs text-slate-500">
                      {letter.eventId.slice(0, 8)}
                    </span>
                  </th>
                  <td className="min-w-48 px-3 py-2 break-all">
                    {letter.endpointUrl}
                  </td>
                  <td className="px-3 py-2">{letter.attemptCount}</td>
                  <td className="px-3 py-2">
                    {letter.failureReason ?? 'Unknown'}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {lastAttempt(letter)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <time dateTime={letter.deadLetteredAt}>
                      {formatDate(letter.deadLetteredAt)}
                    </time>
                  </td>
                  <td className="px-3 py-2">
                    <Button
                      aria-disabled={replay.isBusy}
                      aria-label={`Replay ${letter.eventType} ${letter.eventId.slice(0, 8)} to ${letter.endpointUrl}`}
                      onClick={() => {
                        replay.mutate({
                          kind: 'event',
                          eventId: letter.eventId,
                          endpointId: letter.endpointId,
                        });
                      }}
                    >
                      Replay
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <Pagination
          page={page}
          totalPages={data.meta.totalPages}
          onChange={goTo}
        />
      )}
      {isBatchOpen && (
        <BatchReplayDialog
          filters={filters}
          isPending={replay.isBusy}
          data={isBatch ? replay.data : undefined}
          error={isBatch ? replay.error : null}
          onReplay={(body) => {
            replay.mutate({ kind: 'batch', body });
          }}
          onClose={() => {
            setBatchOpen(false);
          }}
        />
      )}
    </>
  );
}

export function DlqPage() {
  const [live, setLive] = useState(true);

  return (
    <div className="space-y-4">
      <title>Dead Letter Queue · Webhook Engine</title>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">DLQ</h1>
        <LiveToggle live={live} onChange={setLive} />
      </div>
      <RequireSession>
        <DeadLetters live={live} />
      </RequireSession>
    </div>
  );
}
