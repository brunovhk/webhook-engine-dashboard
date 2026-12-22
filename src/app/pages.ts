import { lazy } from 'react';

/* Each page is its own chunk, downloaded on the first visit. */

export const DlqPage = lazy(async () => ({
  default: (await import('../features/dlq/DlqPage')).DlqPage,
}));

export const EditEndpointPage = lazy(async () => ({
  default: (await import('../features/endpoints/EditEndpointPage'))
    .EditEndpointPage,
}));

export const EndpointDetailPage = lazy(async () => ({
  default: (await import('../features/endpoints/EndpointDetailPage'))
    .EndpointDetailPage,
}));

export const EndpointsPage = lazy(async () => ({
  default: (await import('../features/endpoints/EndpointsPage')).EndpointsPage,
}));

export const NewEndpointPage = lazy(async () => ({
  default: (await import('../features/endpoints/NewEndpointPage'))
    .NewEndpointPage,
}));

export const EventPage = lazy(async () => ({
  default: (await import('../features/events/EventPage')).EventPage,
}));

export const EventsPage = lazy(async () => ({
  default: (await import('../features/events/EventsPage')).EventsPage,
}));

export const OverviewPage = lazy(async () => ({
  default: (await import('../features/overview/OverviewPage')).OverviewPage,
}));

export const PlaygroundPage = lazy(async () => ({
  default: (await import('../features/playground/PlaygroundPage'))
    .PlaygroundPage,
}));
