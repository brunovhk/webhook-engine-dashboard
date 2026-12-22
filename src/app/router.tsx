import type { RouteObject } from 'react-router-dom';
import { DlqPage } from '../features/dlq/DlqPage';
import { EditEndpointPage } from '../features/endpoints/EditEndpointPage';
import { EndpointDetailPage } from '../features/endpoints/EndpointDetailPage';
import { EndpointsPage } from '../features/endpoints/EndpointsPage';
import { NewEndpointPage } from '../features/endpoints/NewEndpointPage';
import { EventPage } from '../features/events/EventPage';
import { EventsPage } from '../features/events/EventsPage';
import { HealthBanner } from '../features/health/HealthBanner';
import { HealthIndicator } from '../features/health/HealthIndicator';
import { OverviewPage } from '../features/overview/OverviewPage';
import { PlaygroundPage } from '../features/playground/PlaygroundPage';
import { LiveDemoBadge } from '../features/session/LiveDemoBadge';
import { SessionBanner } from '../features/session/SessionBanner';
import { AppShell } from '../layouts/AppShell';
import { NotFoundPage } from '../shared/ui/NotFoundPage';
import { RouteError } from '../shared/ui/RouteError';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: (
      <AppShell
        liveDemoBadge={<LiveDemoBadge />}
        healthIndicator={<HealthIndicator />}
        banners={
          <>
            <HealthBanner />
            <SessionBanner />
          </>
        }
      />
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'endpoints', element: <EndpointsPage /> },
      { path: 'endpoints/new', element: <NewEndpointPage /> },
      { path: 'endpoints/:id', element: <EndpointDetailPage /> },
      { path: 'endpoints/:id/edit', element: <EditEndpointPage /> },
      { path: 'events', element: <EventsPage /> },
      { path: 'events/:id', element: <EventPage /> },
      { path: 'dlq', element: <DlqPage /> },
      { path: 'playground', element: <PlaygroundPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
