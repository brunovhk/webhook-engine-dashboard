import { useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PROTECTED_KEY } from '../../core/query/api-context';
import { useStickyError } from '../../shared/lib/useStickyError';
import { Button } from '../../shared/ui/Button';
import { ErrorState, Skeleton } from '../../shared/ui/feedback';
import { LiveToggle } from '../../shared/ui/LiveToggle';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Panel } from '../../shared/ui/Panel';
import { KpiCards } from './KpiCards';
import { useMetrics, useRecentEvents } from './queries';
import { RecentEvents } from './RecentEvents';
import { readWindow, writeWindow } from './time-window';
import { TimeWindowSelector } from './TimeWindowSelector';

// Recharts is by far the heaviest dependency of this page.
const StatusChart = lazy(async () => ({
  default: (await import('./StatusChart')).StatusChart,
}));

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
  const queryClient = useQueryClient();

  return (
    <div className="space-y-5">
      <title>Overview · Webhook Engine</title>
      <PageHeader
        title="Overview"
        description="Deliveries in the chosen window."
      >
        <LiveToggle live={live} onChange={setLive} />
        <Button
          onClick={() =>
            void queryClient.refetchQueries({
              queryKey: [PROTECTED_KEY],
              type: 'active',
            })
          }
        >
          Refresh
        </Button>
      </PageHeader>

      <OverviewData live={live} />
    </div>
  );
}
