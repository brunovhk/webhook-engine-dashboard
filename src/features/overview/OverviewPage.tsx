import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PROTECTED_KEY, useCanQuery } from '../../core/query/api-context';
import { useStickyError } from '../../shared/lib/useStickyError';
import { Button } from '../../shared/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../shared/ui/feedback';
import { KpiCards } from './KpiCards';
import { useMetrics, useRecentEvents } from './queries';
import { RecentEvents } from './RecentEvents';
import { readWindow, writeWindow } from './time-window';
import { TimeWindowSelector } from './TimeWindowSelector';

// Recharts is by far the heaviest dependency of this page.
const StatusChart = lazy(async () => ({
  default: (await import('./StatusChart')).StatusChart,
}));

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="mb-2 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Mounted only with a session, so that nothing it remembers, such as the
 * previous metrics, outlives a sign out.
 */
function OverviewData({ live }: { live: boolean }) {
  const [params, setParams] = useSearchParams();
  const window = readWindow(params);
  const metrics = useMetrics(window, live);
  const events = useRecentEvents(live);
  const metricsError = useStickyError(metrics);
  const eventsError = useStickyError(events);

  return (
    <>
      <TimeWindowSelector
        value={window}
        onChange={(next) => {
          setParams(writeWindow(next), { replace: true });
        }}
      />

      {metricsError && (
        <ErrorState
          message={`Could not load metrics. ${metricsError.message}`}
          onRetry={() => void metrics.refetch()}
        />
      )}
      {metrics.isPending && !metricsError && (
        <div role="status" aria-label="Loading metrics">
          <Skeleton className="h-28" />
        </div>
      )}
      {metrics.data && <KpiCards metrics={metrics.data} />}

      <div className="grid gap-4 lg:grid-cols-2">
        {metrics.data && (
          <Panel title="Delivery status">
            <Suspense fallback={<Skeleton className="h-56" />}>
              <StatusChart counts={metrics.data.deliveries} />
            </Suspense>
          </Panel>
        )}
        <Panel title="Recent events">
          {eventsError && (
            <ErrorState
              message={`Could not load events. ${eventsError.message}`}
              onRetry={() => void events.refetch()}
            />
          )}
          {events.isPending && !eventsError && (
            <div role="status" aria-label="Loading events">
              <Skeleton className="h-40" />
            </div>
          )}
          {events.data && <RecentEvents events={events.data.data} />}
        </Panel>
      </div>
    </>
  );
}

export function OverviewPage() {
  const [live, setLive] = useState(true);
  const canQuery = useCanQuery();
  const queryClient = useQueryClient();

  return (
    <div className="space-y-4">
      <title>Overview · Webhook Engine</title>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold tracking-tight">
          Overview
        </h1>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={live}
            onChange={(event) => {
              setLive(event.target.checked);
            }}
          />
          Live
        </label>
        <Button
          disabled={!canQuery}
          onClick={() =>
            void queryClient.refetchQueries({
              queryKey: [PROTECTED_KEY],
              type: 'active',
            })
          }
        >
          Refresh
        </Button>
      </div>

      {canQuery ? (
        <OverviewData live={live} />
      ) : (
        <EmptyState message="There is no data to show without a demo session." />
      )}
    </div>
  );
}
