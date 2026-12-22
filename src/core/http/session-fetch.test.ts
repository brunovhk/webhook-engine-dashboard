import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { eventList } from '../../test/fixtures';
import { API, fakeBackend, server } from '../../test/server';
import { createApi } from './api-client';

/**
 * A client for a visitor who is already in, on a backend whose session has
 * expired since: the case that is renewed.
 */
async function expired(backend: ReturnType<typeof fakeBackend>) {
  const api = createApi();
  backend.state.signedIn = true;
  await api.session.probe();
  backend.state.signedIn = false;
  backend.calls.length = 0;
  return api;
}

describe('session aware client', () => {
  it('renews once for concurrent 401s and replays each request', async () => {
    const backend = fakeBackend();
    const { client, session } = await expired(backend);

    const results = await Promise.all([
      client.GET('/events'),
      client.GET('/events'),
      client.GET('/metrics/summary'),
    ]);

    expect(results.map(({ response }) => response.status)).toEqual([
      200, 200, 200,
    ]);
    expect(backend.count('POST /auth/demo-session')).toBe(1);
    expect(backend.count('GET /events')).toBe(4);
    expect(session.getState().status).toBe('active');
  });

  it('retries a stale 401 without starting another session', async () => {
    const backend = fakeBackend();
    let releaseSlow: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => {
      releaseSlow = resolve;
    });
    let attempts = 0;
    server.use(
      http.get(`${API}/dlq`, async () => {
        attempts += 1;
        if (attempts > 1) {
          return HttpResponse.json({ data: [], meta: eventList.meta });
        }
        await slow;
        return backend.unauthorized();
      }),
    );
    const { client } = await expired(backend);

    const pending = client.GET('/dlq');
    await client.GET('/events'); // renews while `/dlq` is still waiting
    releaseSlow();

    expect((await pending).response.status).toBe(200);
    expect(backend.count('POST /auth/demo-session')).toBe(1);
  });

  it('does not replay a stale request after signing out', async () => {
    const backend = fakeBackend();
    let release: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => {
      release = resolve;
    });
    let attempts = 0;
    server.use(
      http.get(`${API}/dlq`, async () => {
        attempts += 1;
        await slow;
        return backend.unauthorized();
      }),
    );
    const { client, session } = await expired(backend);

    const pending = client.GET('/dlq');
    await client.GET('/events');
    await session.signOut();
    release();

    expect((await pending).response.status).toBe(401);
    expect(attempts).toBe(1);
  });

  it('does not replay a stale request once someone has entered again', async () => {
    const backend = fakeBackend();
    let release: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => {
      release = resolve;
    });
    let attempts = 0;
    server.use(
      http.get(`${API}/dlq`, async () => {
        attempts += 1;
        await slow;
        return backend.unauthorized();
      }),
    );
    const { client, session } = await expired(backend);

    const pending = client.GET('/dlq');
    await client.GET('/events');
    await session.signOut();
    await session.startNew();
    release();

    expect((await pending).response.status).toBe(401);
    expect(attempts).toBe(1);
  });

  it('learns from a successful request that the session is active', async () => {
    fakeBackend({ signedIn: true });
    const { client, session } = createApi();

    await client.GET('/events');

    expect(session.getState()).toEqual({ status: 'active' });
  });

  it('gives session calls a time limit', async () => {
    const backend = fakeBackend();
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation(() => AbortSignal.abort());
    const { session } = await expired(backend);

    expect(await session.renew()).toBe(false);
    await session.signOut();

    expect(timeout.mock.calls).toEqual([[10_000], [10_000]]);
    expect(backend.calls).toEqual([]);
  });

  it('replays a request body after renewing', async () => {
    const backend = fakeBackend();
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/events`, async ({ request }) => {
        bodies.push(await request.json());
        return backend.state.signedIn
          ? HttpResponse.json(eventList.data[0], { status: 202 })
          : backend.unauthorized();
      }),
    );
    const { client } = await expired(backend);
    const body = { eventType: 'order.created', payload: { id: 1 } };

    const { response } = await client.POST('/events', {
      params: { header: { 'Idempotency-Key': 'order-1' } },
      body,
    });

    expect(response.status).toBe(202);
    expect(bodies).toEqual([body, body]);
  });

  it('stops renewing when the new cookie is not accepted', async () => {
    const backend = fakeBackend();
    server.use(http.get(`${API}/events`, () => backend.unauthorized()));
    const { client, session } = await expired(backend);

    const first = await client.GET('/events');
    const second = await client.GET('/events');

    expect(first.response.status).toBe(401);
    expect(second.response.status).toBe(401);
    expect(backend.count('POST /auth/demo-session')).toBe(1);
    expect(session.getState()).toMatchObject({ status: 'error' });
  });

  it('sends cookies and never an API key, on every kind of call', async () => {
    const backend = fakeBackend();
    // MSW drops `credentials` from what its handlers see, so inspect what the
    // clients hand to `fetch`. They capture it on creation, hence spy first.
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { client, publicClient, session } = await expired(backend);

    await client.GET('/events');
    await publicClient.GET('/health');
    await session.signOut();

    const requests = fetchSpy.mock.calls.map(([request]) => request);
    expect(requests).toHaveLength(6);
    for (const request of requests) {
      expect(request).toBeInstanceOf(Request);
      expect(request).toMatchObject({ credentials: 'include' });
      expect(
        request instanceof Request && request.headers.has('x-api-key'),
      ).toBe(false);
    }
  });
});
