import { Funnel, ListRestart, RotateCcw, X } from 'lucide-react';
import { DataTable } from '../../shared/ui/DataTable';
import { PageHeader } from '../../shared/ui/PageHeader';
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
        <Button type="submit">
          <Funnel aria-hidden="true" />
          Apply filters
        </Button>
        <Button
          onClick={() => {
            reset({ endpointId: '', eventType: '' });
            onApply({});
          }}
        >
          <X aria-hidden="true" />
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
          <ListRestart aria-hidden="true" />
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
        <DataTable
          caption="Dead-lettered deliveries"
          columns={COLUMNS}
          busy={query.isPlaceholderData}
        >
          {data.data.map((letter) => (
            <tr key={letter.deliveryId}>
              <th scope="row" className="font-normal">
                <Link
                  to={`/events/${letter.eventId}`}
                  className="font-mono link"
                >
                  {letter.eventType}
                </Link>
                <span className="block font-mono text-xs text-slate-600">
                  {letter.eventId.slice(0, 8)}
                </span>
              </th>
              <td className="min-w-48 break-all">{letter.endpointUrl}</td>
              <td>{letter.attemptCount}</td>
              <td>{letter.failureReason ?? 'Unknown'}</td>
              <td className="whitespace-nowrap">{lastAttempt(letter)}</td>
              <td className="whitespace-nowrap">
                <time dateTime={letter.deadLetteredAt}>
                  {formatDate(letter.deadLetteredAt)}
                </time>
              </td>
              <td>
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
                  <RotateCcw aria-hidden="true" />
                  Replay
                </Button>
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
      <PageHeader title="DLQ" description="Deliveries that ran out of retries.">
        <LiveToggle live={live} onChange={setLive} />
      </PageHeader>
      <DeadLetters live={live} />
    </div>
  );
}
