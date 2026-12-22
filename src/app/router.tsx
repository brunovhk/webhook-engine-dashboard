import type { RouteObject } from 'react-router-dom';
import { HealthBanner } from '../features/health/HealthBanner';
import { HealthIndicator } from '../features/health/HealthIndicator';
import { LoginPage } from '../features/session/LoginPage';
import { SessionGate, SessionOutlet } from '../features/session/SessionGate';
import { SessionMenu } from '../features/session/SessionMenu';
import { SessionNotice } from '../features/session/SessionNotice';
import { AppShell } from '../layouts/AppShell';
import { NotFoundPage } from '../shared/ui/NotFoundPage';
import { RouteError } from '../shared/ui/RouteError';
import {
  DlqPage,
  EditEndpointPage,
  EndpointDetailPage,
  EndpointsPage,
  NewEndpointPage,
  EventPage,
  EventsPage,
  OverviewPage,
  PlaygroundPage,
} from './pages';

export const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    path: '/',
    element: (
      <SessionGate>
        <AppShell
          sessionMenu={<SessionMenu />}
          healthIndicator={<HealthIndicator />}
          banners={
            <>
              <HealthBanner />
              <SessionNotice />
            </>
          }
        />
      </SessionGate>
    ),
    errorElement: <RouteError />,
    children: [
      {
        element: <SessionOutlet />,
        children: [
          {
            // A page that fails leaves the navigation in place.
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
        ],
      },
    ],
  },
];
