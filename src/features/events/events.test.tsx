import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  attempt,
  attempts,
  endpoint,
  eventList,
  failedEvent,
} from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, apiError, fakeBackend, server } from '../../test/server';

const detail = `/events/${failedEvent.id}`;
const meta = (total: number, page = 1) => ({
  page,
  limit: 20,
  total,
  totalPages: Math.ceil(total / 20),
});

/** Records the query of every list request. */
function listEvents(
  data: (typeof eventList)['data'] = [failedEvent],
  total = data.length,
) {
  const queries: Record<string, string>[] = [];
  server.use(
    http.get(`${API}/events`, ({ request }) => {
      const query = Object.fromEntries(new URL(request.url).searchParams);
      queries.push(query);
      return HttpResponse.json({ data, meta: meta(total) });
    }),
  );
  return queries;
}

function inspect(
  overrides: Partial<typeof attempts> = {},
  listed: (typeof eventList)['data'] = [failedEvent],
) {
  server.use(
    http.get(`${API}/events/:id/attempts`, () =>
      HttpResponse.json({ ...attempts, ...overrides }),
    ),
  );
  return listEvents(listed);
}

describe('event stream', () => {
  it('lists events with a link to each', async () => {
    fakeBackend({ signedIn: true });
    const queries = listEvents();
    renderApp('/events');

    const row = await screen.findByRole('row', { name: /order\.created/ });
    expect(row).toHaveTextContent('Partially failed');
    expect(
      within(row).getByRole('link', { name: 'order.created' }),
    ).toHaveAttribute('href', detail);
    expect(queries[0]).toEqual({ page: '1', limit: '20' });
  });

  it('sends the filters of the URL and ignores invalid ones', async () => {
    fakeBackend({ signedIn: true });
    const queries = listEvents();
    renderApp(
      `/events?status=FAILED&eventType=order.created&endpointId=${endpoint.id}&from=nonsense&to=2026-01-15T12:00:00.000Z&page=2`,
    );

    await waitFor(() => {
      expect(queries.at(-1)).toEqual({
        status: 'FAILED',
        eventType: 'order.created',
        endpointId: endpoint.id,
        to: '2026-01-15T12:00:00.000Z',
        page: '2',
        limit: '20',
      });
    });
  });

  it.each([
    'status=DONE',
    'endpointId=abc',
    'endpointId=11111111-1111-1111-1111-111111111111',
    'eventType=a%00b',
    'from=%2B275760-09-13T00:00:00.000Z',
    'to=1',
    'from=0000-01-01T00:00:00Z',
    'from=2026-02-01T00:00:00Z&to=2026-01-01T00:00:00Z',
  ])('ignores %s', async (search) => {
    fakeBackend({ signedIn: true });
    const queries = listEvents();
    renderApp(`/events?${search}`);

    await screen.findByRole('table');
    expect(queries[0]).toEqual({ page: '1', limit: '20' });
  });

  it('writes applied filters to the URL and returns to page 1', async () => {
    fakeBackend({ signedIn: true });
    listEvents([failedEvent], 40);
    const { router, user } = renderApp('/events?page=2');

    await user.selectOptions(await screen.findByLabelText('Status'), 'FAILED');
    await user.type(screen.getByLabelText('Event type'), 'order.created');
    await user.type(screen.getByLabelText('To'), '2026-01-15T10:00');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    const search = new URLSearchParams(router.state.location.search);
    expect(search.get('status')).toBe('FAILED');
    expect(search.get('eventType')).toBe('order.created');
    expect(search.has('page')).toBe(false);
    // The bound covers the whole minute.
    expect(new Date(search.get('to') ?? '').getSeconds()).toBe(59);
    expect(new Date(search.get('to') ?? '').getMilliseconds()).toBe(999);
  });

  it('keeps an unknown endpoint selected', async () => {
    fakeBackend({ signedIn: true });
    listEvents();
    renderApp('/events?endpointId=00000000-0000-4000-8000-000000000009');

    await screen.findByRole('option', { name: /hooks\.example\.com/ });
    expect(screen.getByLabelText('Endpoint')).toHaveValue(
      '00000000-0000-4000-8000-000000000009',
    );
  });

  it('tells no events from no match', async () => {
    fakeBackend({ signedIn: true });
    listEvents([]);
    const { router } = renderApp('/events');
    expect(await screen.findByText('No events yet.')).toBeVisible();

    await router.navigate('/events?status=FAILED');
    expect(await screen.findByText('No event matches.')).toBeVisible();
  });

  it('shows a failure with a way to retry', async () => {
    fakeBackend({ signedIn: true });
    server.use(http.get(`${API}/events`, () => apiError(500, 'Broken')));
    renderApp('/events');

    expect(await screen.findByRole('alert')).toHaveTextContent('Broken');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  it('comes back to the filtered list from an event', async () => {
    fakeBackend({ signedIn: true });
    inspect();
    const { router, user } = renderApp('/events?status=FAILED');

    await user.click(
      await screen.findByRole('link', { name: 'order.created' }),
    );
    await user.click(await screen.findByRole('link', { name: 'All events' }));

    expect(router.state.location.search).toBe('?status=FAILED');
  });
});

describe('event inspector', () => {
  it('shows the payload, deliveries and attempts', async () => {
    fakeBackend({ signedIn: true });
    const queries = inspect();
    renderApp(detail);

    const list = await screen.findByRole('list', { name: 'Deliveries' });
    expect(list).toHaveTextContent('Dead-lettered');
    expect(list).toHaveTextContent('5 attempts');
    expect(screen.getByText('Idempotency-Key: order-1042')).toBeVisible();
    expect(screen.getByText(/"orderId": "ord_123"/)).toBeVisible();

    const timeline = screen.getByRole('list', { name: 'Attempts' });
    expect(timeline).toHaveTextContent('HTTP 500');
    expect(timeline).toHaveTextContent('84 ms');
    expect(timeline).toHaveTextContent('Only the first 2 KB');
    // Rendered as text, never as markup.
    expect(timeline).toHaveTextContent('<script>alert(1)</script>');
    expect(timeline.querySelector('script')).toBeNull();

    expect(queries).toContainEqual({
      eventType: 'order.created',
      from: failedEvent.createdAt,
      to: failedEvent.createdAt,
      limit: '100',
    });
  });

  it('accepts an attempt that never got an answer', async () => {
    fakeBackend({ signedIn: true });
    inspect({
      attempts: [
        {
          ...attempt,
          httpStatusCode: null,
          latencyMs: null,
          completedAt: null,
          responseBodySnippet: null,
          errorMessage: 'timeout',
        },
      ],
    });
    renderApp(detail);

    const timeline = await screen.findByRole('list', { name: 'Attempts' });
    expect(timeline).toHaveTextContent('No response');
    expect(timeline).not.toHaveTextContent('Response body');
  });

  it('pages the attempts', async () => {
    fakeBackend({ signedIn: true });
    const pages: string[] = [];
    listEvents();
    server.use(
      http.get(`${API}/events/:id/attempts`, ({ request }) => {
        const page = new URL(request.url).searchParams.get('page') ?? '';
        pages.push(page);
        return HttpResponse.json({
          ...attempts,
          meta: meta(45, Number(page)),
        });
      }),
    );
    const { router, user } = renderApp(detail);

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Page 2 of 3')).toBeVisible();
    expect(router.state.location.search).toBe('?page=2');
    expect(pages).toEqual(['1', '2']);
  });

  it('explains an event nobody was subscribed to', async () => {
    fakeBackend({ signedIn: true });
    inspect({ attempts: [], meta: meta(0) }, [
      { ...failedEvent, status: 'DELIVERED', deliveries: [] },
    ]);
    renderApp(detail);

    expect(await screen.findByText(/No endpoint was subscribed/)).toBeVisible();
    expect(screen.getByText('No attempt has finished yet.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Replay/ })).toBeNull();
  });

  it('works without the delivery statuses', async () => {
    fakeBackend({ signedIn: true });
    inspect();
    server.use(http.get(`${API}/events`, () => apiError(500, 'Broken')));
    renderApp(detail);

    expect(
      await screen.findByText('The status of each delivery is unavailable.'),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Replay all failed' }),
    ).toBeVisible();
  });

  it.each([400, 404])('shows a %i as a missing event', async (status) => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/events/:id/attempts`, () => apiError(status, 'No')),
    );
    renderApp('/events/abc');

    expect(await screen.findByText('This event does not exist.')).toBeVisible();
  });

  it('leaves no data behind on sign out', async () => {
    fakeBackend({ signedIn: true });
    inspect();
    const { user } = renderApp(detail);
    await screen.findByRole('list', { name: 'Attempts' });

    await user.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(screen.queryByText(/ord_123/)).toBeNull();
    });
  });

  it('is reached from the recent events', async () => {
    fakeBackend({ signedIn: true });
    renderApp('/');

    expect(
      await screen.findByRole('link', { name: 'order.created' }),
    ).toHaveAttribute('href', detail);
  });
});

describe('filter form and history', () => {
  it('follows Back and Forward, and Clear empties it', async () => {
    fakeBackend({ signedIn: true });
    listEvents();
    const { router, user } = renderApp('/events');
    await user.type(await screen.findByLabelText('Event type'), 'a.b');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    await router.navigate(-1);
    await waitFor(() => {
      expect(screen.getByLabelText('Event type')).toHaveValue('');
    });
    await router.navigate(1);
    await waitFor(() => {
      expect(screen.getByLabelText('Event type')).toHaveValue('a.b');
    });

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByLabelText('Event type')).toHaveValue('');
    expect(router.state.location.search).toBe('');
  });

  it('adds no history entry when nothing changes', async () => {
    fakeBackend({ signedIn: true });
    listEvents();
    const { router, user } = renderApp('/events?status=FAILED');

    await user.click(
      await screen.findByRole('button', { name: 'Apply filters' }),
    );

    expect(router.state.historyAction).toBe('REPLACE');
  });

  it('refuses a "to" before "from"', async () => {
    fakeBackend({ signedIn: true });
    listEvents();
    const { router, user } = renderApp('/events');
    await user.type(await screen.findByLabelText('From'), '2026-01-15T10:00');
    await user.type(screen.getByLabelText('To'), '2026-01-14T10:00');

    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(await screen.findByText(/must not be before/)).toBeVisible();
    expect(router.state.location.search).toBe('');
  });

  it('selects a listed endpoint from the URL and keeps the focus', async () => {
    fakeBackend({ signedIn: true });
    listEvents();
    renderApp(`/events?endpointId=${endpoint.id}`);
    const select = await screen.findByLabelText('Endpoint');
    select.focus();

    await screen.findByRole('option', { name: /hooks\.example\.com/ });

    expect(select).toHaveValue(endpoint.id);
    expect(select).toHaveFocus();
    expect(screen.getByLabelText('Endpoint')).toBe(select);
  });
});

describe('inspector under failures', () => {
  it('keeps the event when another page of attempts fails', async () => {
    fakeBackend({ signedIn: true });
    listEvents();
    server.use(
      http.get(`${API}/events/:id/attempts`, ({ request }) =>
        new URL(request.url).searchParams.get('page') === '1'
          ? HttpResponse.json({ ...attempts, meta: meta(45) })
          : apiError(500, 'Broken'),
      ),
    );
    const { user } = renderApp(detail);

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Broken');
    expect(screen.getByRole('list', { name: 'Deliveries' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Previous' })).toBeVisible();
    expect(screen.getByText(/page 2 has not loaded/)).toBeVisible();
  });

  it('keeps the statuses and offers to reload them', async () => {
    fakeBackend({ signedIn: true });
    inspect();
    server.use(
      http.post(`${API}/events/:id/replay`, () => {
        server.use(http.get(`${API}/events`, () => apiError(500, 'Broken')));
        return HttpResponse.json(
          { replayed: 1, skipped: 0, remaining: 0 },
          { status: 202 },
        );
      }),
    );
    const { user } = renderApp(detail);
    await screen.findByRole('list', { name: 'Deliveries' });

    await user.click(screen.getByRole('button', { name: 'Replay all failed' }));

    expect(await screen.findByText(/may be out of date/)).toBeVisible();
    expect(screen.getByRole('list', { name: 'Deliveries' })).toBeVisible();
    listEvents();
    await user.click(screen.getByRole('button', { name: 'Reload statuses' }));
    await waitFor(() => {
      expect(screen.queryByText(/may be out of date/)).toBeNull();
    });
    expect(screen.getByRole('heading', { name: 'Deliveries' })).toHaveFocus();
  });

  it('shows the new event status when only the statuses fail', async () => {
    fakeBackend({ signedIn: true });
    inspect();
    server.use(
      http.post(`${API}/events/:id/replay`, () => {
        server.use(
          http.get(`${API}/events`, () => apiError(500, 'Broken')),
          http.get(`${API}/events/:id/attempts`, () =>
            HttpResponse.json({
              ...attempts,
              event: { ...attempts.event, status: 'PROCESSING' },
            }),
          ),
        );
        return HttpResponse.json(
          { replayed: 1, skipped: 0, remaining: 0 },
          { status: 202 },
        );
      }),
    );
    const { user } = renderApp(detail);
    await screen.findByRole('list', { name: 'Deliveries' });

    await user.click(screen.getByRole('button', { name: 'Replay all failed' }));

    expect(await screen.findByText('Processing')).toBeVisible();
    // On the only page there is nowhere to go.
    expect(
      screen.queryByRole('button', { name: 'last page of attempts' }),
    ).toBeNull();
    expect(screen.getByText(/appear in the timeline below/)).toBeVisible();
  });

  it('offers no replay for a delivered event without statuses', async () => {
    fakeBackend({ signedIn: true });
    inspect({ event: { ...attempts.event, status: 'DELIVERED' } });
    server.use(http.get(`${API}/events`, () => apiError(500, 'Broken')));
    renderApp(detail);

    await screen.findByText('The status of each delivery is unavailable.');
    expect(screen.queryByRole('button', { name: /^Replay/ })).toBeNull();
  });
});
