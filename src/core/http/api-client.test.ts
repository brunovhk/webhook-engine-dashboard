import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const server = setupServer();

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

describe('apiClient', () => {
  it('calls the same-origin proxy with cookies and no API key', async () => {
    server.use(
      http.get('http://localhost:5173/api/health', () =>
        HttpResponse.json({
          status: 'ok',
          checks: { postgres: 'up', redis: 'up' },
        }),
      ),
    );
    // MSW does not preserve `credentials` on the request its handlers see, so
    // inspect what the client hands to `fetch`. The client captures `fetch`
    // when it is created, hence the spy before the import.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { apiClient } = await import('./api-client');

    const { data } = await apiClient.GET('/health');

    expect(data?.status).toBe('ok');
    const [request] = fetchSpy.mock.calls[0] ?? [];
    expect(request).toBeInstanceOf(Request);
    expect(request).toMatchObject({ credentials: 'include' });
    expect(request instanceof Request && request.headers.has('x-api-key')).toBe(
      false,
    );
  });
});
