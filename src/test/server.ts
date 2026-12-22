import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { eventList, healthy, metrics } from './fixtures';

export const API = 'http://localhost:5173/api';

export const server = setupServer();

interface FakeBackendOptions {
  /** Whether the browser already holds a valid session cookie. */
  signedIn?: boolean;
}

/**
 * The backend as the dashboard sees it. MSW cannot keep an `HttpOnly` cookie,
 * so the session lives in a flag, and every request is recorded.
 */
export function fakeBackend({ signedIn = false }: FakeBackendOptions = {}) {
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
  );

  return {
    calls,
    state,
    count: (prefix: string) =>
      calls.filter((call) => call.startsWith(prefix)).length,
    unauthorized,
  };
}
