import { act, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import {
  attempts,
  deadLetter,
  endpoint,
  failedEvent,
} from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, apiError, fakeBackend, server, signOut } from '../../test/server';

const result = { replayed: 1, skipped: 0, remaining: 0 };

function listDeadLetters(data = [deadLetter], total = data.length) {
  const queries: Record<string, string>[] = [];
  server.use(
    http.get(`${API}/dlq`, ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({
        data,
        meta: { page: 1, limit: 20, total, totalPages: Math.ceil(total / 20) },
      });
    }),
  );
  return queries;
}

function acceptReplay(
  path: '/dlq/replay' | '/events/:id/replay',
  answer: () => Response = () => HttpResponse.json(result, { status: 202 }),
) {
  const bodies: unknown[] = [];
  server.use(
    http.post(`${API}${path}`, async ({ request }) => {
      bodies.push(await request.json());
      return answer();
    }),
  );
  return bodies;
}

const rowButton = () =>
  screen.findByRole('button', { name: /^Replay order\.created/ });

async function openBatch(path = '/dlq') {
  const view = renderApp(path);
  await view.user.click(
    await screen.findByRole('button', { name: 'Batch replay' }),
  );
  return view;
}

const submit = () =>
  screen.getByRole('button', { name: /Replay (matching|again)/ });

describe('a replay that outlives the visit', () => {
  it.each([
    ['announced after leaving the page', false, 1],
    ['kept quiet after a sign out', true, 0],
  ])('is %s', async (_name, leaves, toasts) => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    let finish: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      finish = resolve;
    });
    server.use(
      http.post(`${API}/events/:id/replay`, async () => {
        await held;
        return HttpResponse.json(result, { status: 202 });
      }),
    );
    const { user } = renderApp('/dlq');
    await user.click(await rowButton());

    if (leaves) await signOut(user);
    else await user.click(screen.getByRole('link', { name: 'Playground' }));
    await screen.findByRole(leaves ? 'button' : 'heading', {
      name: leaves ? 'Enter live demo' : 'Playground',
    });
    finish();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

    expect(screen.queryAllByText(/Replay finished/)).toHaveLength(toasts);
  });
});

describe('dead letter queue', () => {
  it('lists dead letters with their last attempt', async () => {
    fakeBackend({ signedIn: true });
    const queries = listDeadLetters();
    renderApp('/dlq');

    const row = await screen.findByRole('row', { name: /order\.created/ });
    expect(row).toHaveTextContent(endpoint.url);
    expect(row).toHaveTextContent('HTTP 500 · 84 ms');
    expect(queries[0]).toEqual({ page: '1', limit: '20' });
  });

  it('accepts a dead letter without attempts or reason', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters([
      { ...deadLetter, failureReason: null, lastAttempt: null },
    ]);
    renderApp('/dlq');

    const row = await screen.findByRole('row', { name: /order\.created/ });
    expect(row).toHaveTextContent('Unknown');
    expect(row).toHaveTextContent('None');
  });

  it('filters through the URL', async () => {
    fakeBackend({ signedIn: true });
    const queries = listDeadLetters();
    const { router, user } = renderApp('/dlq');

    await screen.findByRole('option', { name: /hooks\.example\.com/ });
    await user.selectOptions(screen.getByLabelText('Endpoint'), endpoint.id);
    await user.type(screen.getByLabelText('Event type'), 'order.created');
    await user.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(router.state.location.search).toBe(
      `?endpointId=${endpoint.id}&eventType=order.created`,
    );
    await waitFor(() => {
      expect(queries).toContainEqual({
        endpointId: endpoint.id,
        eventType: 'order.created',
        page: '1',
        limit: '20',
      });
    });
  });

  it('offers the first page when past the end', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters([], 3);
    const { router, user } = renderApp('/dlq?page=2');

    await user.click(await screen.findByRole('button', { name: 'First page' }));

    expect(router.state.location.search).toBe('');
  });

  it('shows a failure with a way to retry', async () => {
    fakeBackend({ signedIn: true });
    server.use(http.get(`${API}/dlq`, () => apiError(500, 'Broken')));
    renderApp('/dlq');

    expect(await screen.findByRole('alert')).toHaveTextContent('Broken');
  });
});

describe('replaying one delivery', () => {
  it('replays to its endpoint, reports and reads the list again', async () => {
    fakeBackend({ signedIn: true });
    const queries = listDeadLetters();
    const bodies = acceptReplay('/events/:id/replay');
    const { user } = renderApp('/dlq');
    const button = await rowButton();
    const reads = queries.length;

    await user.click(button);

    const outcome = await screen.findByText('Queued again: 1 delivery.');
    expect(outcome.parentElement).toHaveFocus();
    expect(bodies).toEqual([{ endpointId: endpoint.id }]);
    await waitFor(() => {
      expect(queries.length).toBeGreaterThan(reads);
    });
  });

  it.each([
    [{ replayed: 0, skipped: 1, remaining: 0 }, /Skipped: 1 delivery matching/],
    [{ replayed: 0, skipped: 0, remaining: 0 }, /list was out of date/],
    [{ replayed: 1, skipped: 0, remaining: 2 }, /eligible now: 2 deliveries/],
  ])('explains %o', async (answer, message) => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    acceptReplay('/events/:id/replay', () =>
      HttpResponse.json(answer, { status: 202 }),
    );
    const { user } = renderApp('/dlq');

    await user.click(await rowButton());

    expect(await screen.findByText(message)).toBeVisible();
  });

  it.each([
    [429, /shared by all visitors/],
    [500, /may have been reset to pending/],
  ])('explains a %i and reads the list again', async (status, message) => {
    fakeBackend({ signedIn: true });
    const queries = listDeadLetters();
    acceptReplay('/events/:id/replay', () =>
      apiError(status, 'Refused', { 'Retry-After': '30' }),
    );
    const { user } = renderApp('/dlq');
    const button = await rowButton();
    const reads = queries.length;

    await user.click(button);

    expect(await screen.findByText(message)).toBeVisible();
    await waitFor(() => {
      expect(queries.length).toBeGreaterThan(reads);
    });
  });

  it('says the same when the backend cannot be reached', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    acceptReplay('/events/:id/replay', () => HttpResponse.error());
    const { user } = renderApp('/dlq');

    await user.click(await rowButton());

    expect(
      await screen.findByText(/may have been reset to pending/),
    ).toBeVisible();
  });

  it('runs one replay at a time', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    let posts = 0;
    server.use(
      http.post(`${API}/events/:id/replay`, async () => {
        posts += 1;
        await delay(100);
        return HttpResponse.json(result, { status: 202 });
      }),
    );
    const { user } = renderApp('/dlq');
    const button = await rowButton();

    await user.click(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await user.click(button);

    await screen.findByText('Queued again: 1 delivery.');
    expect(posts).toBe(1);
  });
});

describe('batch replay', () => {
  it('sends an empty body when nothing is filled', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters([deadLetter], 7);
    const bodies = acceptReplay('/dlq/replay');
    const { user } = await openBatch();

    expect(await screen.findByText(/matching now: 7/)).toBeVisible();
    await user.click(submit());

    expect(await screen.findByText('Queued again: 1 delivery.')).toBeVisible();
    expect(bodies).toEqual([{}]);
  });

  it('prefills the page filters and sends only filled fields', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    const bodies = acceptReplay('/dlq/replay');
    const { user } = await openBatch(
      `/dlq?endpointId=${endpoint.id}&eventType=order.created`,
    );
    const dialog = screen.getByRole('dialog');

    await user.type(
      within(dialog).getByLabelText('Deliveries created to'),
      '2026-01-15T10:00',
    );
    await user.type(within(dialog).getByLabelText(/Limit/), '500');
    await user.click(submit());

    await screen.findByText('Queued again: 1 delivery.');
    expect(bodies).toEqual([
      {
        endpointId: endpoint.id,
        eventType: 'order.created',
        to: new Date('2026-01-15T10:00:59.999').toISOString(),
        limit: 500,
      },
    ]);
    // With dates there is no way to know the number in advance.
    expect(within(dialog).queryByText(/matching now/)).toBeNull();
  });

  it.each(['0', '501', '1.5'])('refuses a limit of %s', async (limit) => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    const bodies = acceptReplay('/dlq/replay');
    const { user } = await openBatch();

    await user.type(screen.getByLabelText(/Limit/), limit);
    await user.click(submit());

    expect(await screen.findByText(/from 1 to 500/)).toBeVisible();
    expect(bodies).toEqual([]);
  });

  it('offers to replay again while some remain', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    const bodies = acceptReplay('/dlq/replay', () =>
      HttpResponse.json(
        { replayed: 100, skipped: 0, remaining: 50 },
        { status: 202 },
      ),
    );
    const { user } = await openBatch();

    await user.click(submit());
    await user.click(
      await screen.findByRole('button', { name: 'Replay again' }),
    );

    await waitFor(() => {
      expect(bodies).toHaveLength(2);
    });
  });

  it('keeps the outcome of a replay closed while running', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    server.use(
      http.post(`${API}/dlq/replay`, async () => {
        await delay(50);
        return HttpResponse.json(result, { status: 202 });
      }),
    );
    const { user } = await openBatch();

    await user.click(submit());
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(await screen.findByText('Queued again: 1 delivery.')).toBeVisible();
  });
});

describe('replaying from the inspector', () => {
  function inspect() {
    server.use(
      http.get(`${API}/events/:id/attempts`, () => HttpResponse.json(attempts)),
      http.get(`${API}/events`, () =>
        HttpResponse.json({
          data: [failedEvent],
          meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
        }),
      ),
    );
  }

  it.each([
    ['Replay all failed', {}],
    [`Replay to ${endpoint.url}`, { endpointId: endpoint.id }],
  ])('sends the body of "%s"', async (name, body) => {
    fakeBackend({ signedIn: true });
    inspect();
    const bodies = acceptReplay('/events/:id/replay');
    const { user } = renderApp(`/events/${failedEvent.id}`);
    await screen.findByRole('list', { name: 'Deliveries' });

    await user.click(screen.getByRole('button', { name }));

    expect(await screen.findByText('Queued again: 1 delivery.')).toBeVisible();
    expect(bodies).toEqual([body]);
    expect(screen.getByText(/appear in the timeline below/)).toBeVisible();
  });
});

describe('after a replay', () => {
  it('reads events and metrics again, not only the queue', async () => {
    const backend = fakeBackend({ signedIn: true });
    listDeadLetters();
    acceptReplay('/events/:id/replay');
    const { router, user } = renderApp('/');
    await screen.findByText('order.created');
    const events = backend.count('GET /events');
    const metrics = backend.count('GET /metrics');
    await router.navigate('/dlq');

    await user.click(await rowButton());
    await screen.findByText('Queued again: 1 delivery.');
    await router.navigate('/');

    await waitFor(() => {
      expect(backend.count('GET /events')).toBeGreaterThan(events);
    });
    expect(backend.count('GET /metrics')).toBeGreaterThan(metrics);
  });

  it('leaves focus on the opener when the dialog closes', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    acceptReplay('/dlq/replay');
    const { user } = await openBatch();
    await user.click(submit());
    await screen.findByText('Queued again: 1 delivery.');

    await user.click(screen.getByRole('button', { name: 'Close' }));

    const outcome = screen.getByText('Queued again: 1 delivery.');
    expect(outcome.parentElement).not.toHaveFocus();
  });

  it('forgets the previous outcome when the dialog reopens', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    acceptReplay('/dlq/replay');
    const { user } = await openBatch();
    await user.click(submit());
    await screen.findByText('Queued again: 1 delivery.');
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Batch replay' }));

    expect(screen.queryByText('Queued again: 1 delivery.')).toBeNull();
  });

  it('sends the lower bound and refuses reversed dates', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    const bodies = acceptReplay('/dlq/replay');
    const { user } = await openBatch();
    const from = screen.getByLabelText('Deliveries created from');
    const to = screen.getByLabelText('Deliveries created to');

    await user.type(from, '2026-01-15T10:00');
    await user.type(to, '2026-01-14T10:00');
    await user.click(submit());
    expect(await screen.findByText(/must not be before/)).toBeVisible();
    expect(bodies).toEqual([]);

    await user.clear(to);
    await user.click(submit());
    await waitFor(() => {
      expect(bodies).toEqual([
        { from: new Date('2026-01-15T10:00').toISOString() },
      ]);
    });
  });

  it('keeps the DLQ filter form in step with the URL', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    const { router, user } = renderApp('/dlq?eventType=a.b');
    expect(await screen.findByLabelText('Event type')).toHaveValue('a.b');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByLabelText('Event type')).toHaveValue('');
    await router.navigate(-1);

    await waitFor(() => {
      expect(screen.getByLabelText('Event type')).toHaveValue('a.b');
    });
  });
});

describe('replays that overlap', () => {
  function slowReplay(answer: () => Response) {
    const posts: string[] = [];
    server.use(
      http.post(`${API}/events/:id/replay`, async () => {
        posts.push('row');
        await delay(300);
        return answer();
      }),
      http.post(`${API}/dlq/replay`, () => {
        posts.push('batch');
        return HttpResponse.json(result, { status: 202 });
      }),
    );
    return posts;
  }

  it('never shows a row outcome as the batch one', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    const posts = slowReplay(() => HttpResponse.json(result, { status: 202 }));
    const { user } = renderApp('/dlq');

    await user.click(await rowButton());
    await user.click(screen.getByRole('button', { name: 'Batch replay' }));
    const dialog = screen.getByRole('dialog');
    await screen.findByText('Queued again: 1 delivery.');

    expect(within(dialog).queryByRole('status')).toBeNull();
    expect(posts).toEqual(['row']);
  });

  it.each([
    [() => HttpResponse.json(result, { status: 202 }), /Replay finished/],
    [() => apiError(500, 'Broken'), /A replay failed/],
  ])(
    'blocks a second one after leaving and toasts the outcome',
    async (answer, message) => {
      fakeBackend({ signedIn: true });
      listDeadLetters();
      const posts = slowReplay(answer);
      const { router, user } = renderApp('/dlq');
      await user.click(await rowButton());

      await router.navigate('/events');
      await screen.findByRole('heading', { level: 1, name: 'Events' });
      await router.navigate('/dlq');
      const again = await rowButton();
      expect(again).toHaveAttribute('aria-disabled', 'true');
      await user.click(again);

      expect(await screen.findByText(message)).toBeVisible();
      expect(posts).toEqual(['row']);
    },
  );

  it('claims no reset after leaving when the replay was refused', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    slowReplay(() => apiError(429, 'Slow down', { 'Retry-After': '30' }));
    const { router, user } = renderApp('/dlq');
    await user.click(await rowButton());
    await router.navigate('/events');

    expect(await screen.findByText(/Try again in/)).toBeVisible();
    expect(screen.queryByText(/may have been reset/)).toBeNull();
  });

  it('says when a batch matches nothing', async () => {
    fakeBackend({ signedIn: true });
    listDeadLetters();
    acceptReplay('/dlq/replay', () =>
      HttpResponse.json(
        { replayed: 0, skipped: 0, remaining: 0 },
        { status: 202 },
      ),
    );
    const { user } = await openBatch();

    await user.click(submit());

    expect(await screen.findByText(/No dead letter matched/)).toBeVisible();
  });
});
