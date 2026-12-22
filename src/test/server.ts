import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  endpoint,
  eventList,
  healthy,
  metrics,
  protectedEndpoint,
} from './fixtures';

export const API = 'http://localhost:5173/api';

export const server = setupServer();

/**
 * The session check made on load. A handler that overrides `GET /endpoints`
 * returns nothing for it, so that it reaches the fake backend.
 */
export const isProbe = (request: Request) =>
  new URL(request.url).search === '?limit=1';

export const apiError = (
  status: number,
  message: string | string[],
  headers?: Record<string, string>,
) =>
  HttpResponse.json(
    { statusCode: status, message, error: 'Error' },
    { status, headers },
  );

interface FakeBackendOptions {
  /** Whether the browser already holds a valid session cookie. */
  signedIn?: boolean;
  /** The visitor was let in, and the session has expired since. */
  expired?: boolean;
}

/**
 * The backend as the dashboard sees it. MSW cannot keep an `HttpOnly` cookie,
 * so the session lives in a flag, and every request is recorded.
 */
export function fakeBackend({
  signedIn = false,
  expired = false,
}: FakeBackendOptions = {}) {
  const calls: string[] = [];
  const state = { signedIn };

  const unauthorized = () =>
    HttpResponse.json(
      {
        statusCode: 401,
        message: 'Missing or invalid credentials',
        error: 'Unauthorized',
      },
      { status: 401 },
    );
  const record = (request: Request) => {
    const url = new URL(request.url);
    calls.push(`${request.method} ${url.pathname.slice(4)}${url.search}`);
  };

  server.use(
    http.get(`${API}/health`, ({ request }) => {
      record(request);
      return HttpResponse.json(healthy);
    }),
    http.post(`${API}/auth/demo-session`, ({ request }) => {
      record(request);
      state.signedIn = true;
      return HttpResponse.json({ expiresInSeconds: 3600 }, { status: 201 });
    }),
    http.post(`${API}/auth/logout`, ({ request }) => {
      record(request);
      state.signedIn = false;
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`${API}/metrics/summary`, ({ request }) => {
      record(request);
      return state.signedIn ? HttpResponse.json(metrics) : unauthorized();
    }),
    http.get(`${API}/events`, ({ request }) => {
      record(request);
      return state.signedIn ? HttpResponse.json(eventList) : unauthorized();
    }),
    // Walking through every page reaches the queue; its tests bring their own.
    http.get(`${API}/dlq`, ({ request }) => {
      record(request);
      return state.signedIn
        ? HttpResponse.json({
            data: [],
            meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
          })
        : unauthorized();
    }),
  );

  const endpoints = [endpoint, protectedEndpoint];
  server.use(
    http.get(`${API}/endpoints`, ({ request }) => {
      // Recorded apart, so counts of the list are about the pages.
      if (isProbe(request)) calls.push('PROBE');
      else record(request);
      return state.signedIn || (expired && isProbe(request))
        ? HttpResponse.json({
            data: endpoints,
            meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
          })
        : unauthorized();
    }),
    http.get(`${API}/endpoints/:id`, ({ request, params }) => {
      record(request);
      if (!state.signedIn) return unauthorized();
      const found = endpoints.find(({ id }) => id === params.id);
      return found
        ? HttpResponse.json(found)
        : apiError(404, 'Endpoint not found');
    }),
  );

  return {
    calls,
    state,
    count: (prefix: string) =>
      calls.filter((call) => call.startsWith(prefix)).length,
    unauthorized,
  };
}

/** Signs out the way a visitor does, from the header menu. */
export async function signOut(user: UserEvent) {
  // The badge names the state the session is in.
  await user.click(
    screen.getByRole('button', { name: /^(Demo session|Session error)$/ }),
  );
  await user.click(screen.getByRole('button', { name: 'Sign out' }));
}
