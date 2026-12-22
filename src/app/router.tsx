import type { RouteObject } from 'react-router-dom';
import { DlqPage } from '../features/dlq/DlqPage';
import { EndpointsPage } from '../features/endpoints/EndpointsPage';
import { EventsPage } from '../features/events/EventsPage';
import { OverviewPage } from '../features/overview/OverviewPage';
import { PlaygroundPage } from '../features/playground/PlaygroundPage';
import { AppShell } from '../layouts/AppShell';
import { NotFoundPage } from '../shared/ui/NotFoundPage';
import { RouteError } from '../shared/ui/RouteError';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'endpoints', element: <EndpointsPage /> },
      { path: 'events', element: <EventsPage /> },
      { path: 'dlq', element: <DlqPage /> },
      { path: 'playground', element: <PlaygroundPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
