import { screen, waitFor, within } from '@testing-library/react';
import {
  focusManager,
  onlineManager,
  type QueryClient,
} from '@tanstack/react-query';
import { delay, http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as queryClientModule from '../../core/query/query-client';
import { endpoint, protectedEndpoint } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import {
  API,
  apiError,
  fakeBackend,
  isProbe,
  signOut,
  server,
} from '../../test/server';

const SECRET = `whsec_${crypto.randomUUID()}`;
const detail = `/endpoints/${endpoint.id}`;

/** Captures the client, to prove what its caches hold. */
function spyOnQueryClientWithAccess() {
  const create = queryClientModule.createQueryClient;
  const clients: QueryClient[] = [];
  vi.spyOn(queryClientModule, 'createQueryClient').mockImplementation(
    (options) => {
      const client = create(options);
      clients.push(client);
      return client;
    },
  );
  const read = () =>
    JSON.stringify(
      clients.flatMap((client) => [
        ...client
          .getQueryCache()
          .getAll()
          .map((query) => query.state.data),
        ...client
          .getMutationCache()
          .getAll()
          .map((mutation) => mutation.state),
      ]),
    );
  return { read, clients };
}

const spyOnQueryClient = () => spyOnQueryClientWithAccess().read;

const storage = () => JSON.stringify([localStorage, sessionStorage]);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('endpoint list and detail', () => {
  it('lists endpoints and marks the read-only one', async () => {
    fakeBackend({ signedIn: true });
    renderApp('/endpoints');

    const row = await screen.findByRole('row', { name: /hooks\.example\.com/ });
    expect(row).toHaveTextContent('order.created');
    expect(row).toHaveTextContent('100 / 60000 ms');
    expect(row).not.toHaveTextContent('Read-only demo');
    expect(
      screen.getByRole('row', { name: /sandbox\.internal/ }),
    ).toHaveTextContent('Read-only demo');
  });

  it('keeps the page in the URL', async () => {
    const backend = fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/endpoints`, ({ request }) => {
        if (isProbe(request)) return;
        const page = Number(new URL(request.url).searchParams.get('page'));
        backend.calls.push(`page ${String(page)}`);
        return HttpResponse.json({
          data: [endpoint],
          meta: { page, limit: 20, total: 40, totalPages: 2 },
        });
      }),
    );
    const { router, user } = renderApp('/endpoints');

    await user.click(await screen.findByRole('button', { name: 'Next' }));

    await screen.findByText('Page 2 of 2');
    expect(router.state.location.search).toBe('?page=2');
    expect(backend.calls).toContain('page 2');
  });

  it('shows an empty state', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/endpoints`, ({ request }) =>
        isProbe(request)
          ? undefined
          : HttpResponse.json({
              data: [],
              meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
            }),
      ),
    );
    renderApp('/endpoints');

    expect(await screen.findByText('No endpoints yet.')).toBeVisible();
  });

  it('shows a failure with a way to retry', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/endpoints`, ({ request }) =>
        isProbe(request) ? undefined : apiError(500, 'Database is down'),
      ),
    );
    renderApp('/endpoints');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Database is down',
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  it('tells a missing endpoint apart from a failure', async () => {
    fakeBackend({ signedIn: true });
    renderApp('/endpoints/00000000-0000-4000-8000-000000000000');

    expect(
      await screen.findByText('This endpoint does not exist or was deleted.'),
    ).toBeVisible();
  });

  it('shows until when the previous secret signs', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/endpoints/:id`, () =>
        HttpResponse.json({
          ...endpoint,
          previousSecretExpiresAt: new Date(Date.now() + 60_000).toISOString(),
        }),
      ),
    );
    renderApp(detail);

    expect(await screen.findByText(/keeps signing until/)).toBeVisible();
  });
});

describe('protected demo endpoints', () => {
  it('cannot be edited, rotated or deleted', async () => {
    fakeBackend({ signedIn: true });
    const { router, user } = renderApp(`/endpoints/${protectedEndpoint.id}`);

    for (const name of ['Edit', 'Rotate secret', 'Delete']) {
      const button = await screen.findByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAccessibleDescription(/read-only/);
      await user.click(button);
    }

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe(
      `/endpoints/${protectedEndpoint.id}`,
    );
  });

  it('has no edit form either', async () => {
    fakeBackend({ signedIn: true });
    renderApp(`/endpoints/${protectedEndpoint.id}/edit`);

    expect(
      await screen.findByText(/This demo endpoint is read-only/),
    ).toBeVisible();
    expect(screen.queryByLabelText('URL')).not.toBeInTheDocument();
  });

  it('shows the answer if the backend refuses anyway', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.delete(`${API}/endpoints/:id`, () =>
        apiError(403, 'This demo endpoint is read-only'),
      ),
    );
    const { user } = renderApp(detail);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete endpoint' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('read-only');
  });
});

describe('creating an endpoint', () => {
  async function fillAndSubmit() {
    const view = renderApp('/endpoints/new');
    await view.user.type(
      await screen.findByLabelText('URL'),
      'https://hooks.example.com/new',
    );
    await view.user.type(
      screen.getByLabelText('Event types'),
      'order.created, payment.failed',
    );
    await view.user.click(
      screen.getByRole('button', { name: 'Create endpoint' }),
    );
    return view;
  }

  function acceptCreation() {
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/endpoints`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(
          { ...endpoint, secret: SECRET },
          { status: 201 },
        );
      }),
    );
    return bodies;
  }

  it('sends only the filled fields', async () => {
    fakeBackend({ signedIn: true });
    const bodies = acceptCreation();

    await fillAndSubmit();

    await screen.findByRole('dialog', { name: 'Signing secret' });
    expect(bodies).toEqual([
      {
        url: 'https://hooks.example.com/new',
        eventTypes: ['order.created', 'payment.failed'],
        isActive: true,
        timeoutMs: 10000,
      },
    ]);
  });

  it('shows the secret once and keeps it nowhere else', async () => {
    fakeBackend({ signedIn: true });
    acceptCreation();
    const cached = spyOnQueryClient();

    const { router, user } = await fillAndSubmit();
    const dialog = await screen.findByRole('dialog', {
      name: 'Signing secret',
    });
    expect(dialog).toHaveTextContent(SECRET);
    expect(dialog).toHaveTextContent('will not be shown again');
    expect(cached()).toContain(endpoint.id);
    expect(cached()).not.toContain(SECRET);
    expect(storage()).not.toContain(SECRET);

    await user.click(screen.getByRole('button', { name: 'Copy secret' }));
    expect(await navigator.clipboard.readText()).toBe(SECRET);

    await user.click(screen.getByRole('button', { name: 'I have saved it' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(detail);
    });
    expect(document.body).not.toHaveTextContent(SECRET);
    expect(cached()).not.toContain(SECRET);
  });

  it('does not let the secret be left by accident', async () => {
    fakeBackend({ signedIn: true });
    acceptCreation();
    const { router } = await fillAndSubmit();
    const dialog = await screen.findByRole('dialog');

    await router.navigate('/');
    expect(router.state.location.pathname).toBe('/endpoints/new');

    // What a repeated Escape does in a browser.
    if (!(dialog instanceof HTMLDialogElement)) throw new Error('No dialog');
    dialog.close();
    await waitFor(() => {
      expect(dialog).toHaveAttribute('open');
    });

    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it('validates before sending', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp('/endpoints/new');

    await user.type(await screen.findByLabelText('URL'), 'ftp://example.com');
    await user.type(screen.getByLabelText('Event types'), 'Order.Created');
    await user.type(
      screen.getByLabelText('Rate limit: deliveries (optional)'),
      '5',
    );
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    expect(await screen.findByText(/without credentials/)).toBeVisible();
    expect(screen.getByText(/must be "\*" or look like/)).toBeVisible();
    expect(
      screen.getByLabelText('Rate limit: window in ms (optional)'),
    ).toHaveAccessibleDescription('Set both rate limit fields, or neither');
    expect(backend.count('POST /endpoints')).toBe(0);
  });

  it('fills a sandbox URL with the origin of the seeded endpoints', async () => {
    fakeBackend({ signedIn: true });
    const { user } = renderApp('/endpoints/new');
    await screen.findByLabelText('URL');
    // The preset needs the list to have arrived.
    await waitFor(async () => {
      await user.click(screen.getByRole('button', { name: 'flaky' }));
      expect(screen.getByLabelText('URL')).toHaveValue(
        'http://sandbox.internal:4000/sandbox/receiver/flaky',
      );
    });
  });

  it('shows every message of a rejected request', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/endpoints`, () =>
        apiError(400, ['url must be a sandbox receiver', 'second problem']),
      ),
    );

    await fillAndSubmit();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('url must be a sandbox receiver');
    expect(alert).toHaveTextContent('second problem');
  });
});

describe('changing an endpoint', () => {
  function acceptPatch() {
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API}/endpoints/:id`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(endpoint);
      }),
    );
    return bodies;
  }

  it('sends only what changed, with null to clear', async () => {
    fakeBackend({ signedIn: true });
    const bodies = acceptPatch();
    const { router, user } = renderApp(`${detail}/edit`);

    await user.clear(await screen.findByLabelText('Description (optional)'));
    await user.clear(
      screen.getByLabelText('Rate limit: deliveries (optional)'),
    );
    await user.clear(
      screen.getByLabelText('Rate limit: window in ms (optional)'),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(detail);
    });
    expect(bodies).toEqual([
      { description: null, rateLimitMax: null, rateLimitWindowMs: null },
    ]);
  });

  it('sends nothing when nothing changed', async () => {
    fakeBackend({ signedIn: true });
    const bodies = acceptPatch();
    const { router, user } = renderApp(`${detail}/edit`);

    await user.click(
      await screen.findByRole('button', { name: 'Save changes' }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(detail);
    });
    expect(bodies).toEqual([]);
  });

  it('deletes after a confirmation that mentions the history', async () => {
    const backend = fakeBackend({ signedIn: true });
    server.use(
      http.delete(`${API}/endpoints/:id`, () => {
        backend.calls.push('DELETE');
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router, user } = renderApp(detail);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete endpoint?' });
    expect(dialog).toHaveTextContent('delivery history is kept');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(backend.count('DELETE')).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete endpoint' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/endpoints');
    });
    expect(backend.count('DELETE')).toBe(1);
  });

  it('rotates with a grace period and reveals the new secret once', async () => {
    fakeBackend({ signedIn: true });
    const bodies: unknown[] = [];
    server.use(
      http.post(`${API}/endpoints/:id/rotate-secret`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json({ ...endpoint, secret: SECRET });
      }),
    );
    const cached = spyOnQueryClient();
    const { user } = renderApp(detail);

    await user.click(
      await screen.findByRole('button', { name: 'Rotate secret' }),
    );
    const field = screen.getByLabelText('Grace period (seconds)');
    await user.clear(field);
    await user.type(field, '700000');
    await user.click(screen.getByRole('button', { name: 'Rotate' }));
    expect(await screen.findByText(/from 0 to 604800/)).toBeVisible();

    await user.clear(field);
    await user.type(field, '0');
    await user.click(screen.getByRole('button', { name: 'Rotate' }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Signing secret',
    });
    expect(dialog).toHaveTextContent(SECRET);
    expect(bodies).toEqual([{ gracePeriodSeconds: 0 }]);
    expect(cached()).not.toContain(SECRET);

    await user.click(screen.getByRole('button', { name: 'I have saved it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(SECRET);
  });

  it('reports a concurrent rotation', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/endpoints/:id/rotate-secret`, () =>
        apiError(409, 'The secret was rotated concurrently'),
      ),
    );
    const { user } = renderApp(detail);

    await user.click(
      await screen.findByRole('button', { name: 'Rotate secret' }),
    );
    await user.click(screen.getByRole('button', { name: 'Rotate' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('concurrently');
  });
});

/** A response that is held until `release` is called. */
function gate() {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    held,
    release: () => {
      release();
    },
  };
}

describe('while a request is on its way', () => {
  it('cannot close the delete dialog, and Back shows no ghost', async () => {
    fakeBackend({ signedIn: true });
    const { held, release } = gate();
    server.use(
      http.delete(`${API}/endpoints/:id`, async () => {
        await held;
        server.use(
          http.get(`${API}/endpoints/:id`, () =>
            apiError(404, 'Endpoint not found'),
          ),
        );
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router, user } = renderApp('/endpoints');
    await user.click(await screen.findByRole('link', { name: endpoint.url }));

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete endpoint' }));
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    await user.click(cancel);
    const dialog = screen.getByRole('dialog');
    if (!(dialog instanceof HTMLDialogElement)) throw new Error('No dialog');
    dialog.close();
    await waitFor(() => {
      expect(dialog).toHaveAttribute('open');
    });

    release();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/endpoints');
    });
    await router.navigate(detail);
    expect(
      await screen.findByText('This endpoint does not exist or was deleted.'),
    ).toBeVisible();
  });

  it('keeps the rotate dialog and the page until the secret arrives', async () => {
    fakeBackend({ signedIn: true });
    const { held, release } = gate();
    server.use(
      http.post(`${API}/endpoints/:id/rotate-secret`, async () => {
        await held;
        return HttpResponse.json({ ...endpoint, secret: SECRET });
      }),
    );
    const { router, user } = renderApp(detail);
    await user.click(
      await screen.findByRole('button', { name: 'Rotate secret' }),
    );
    await user.click(screen.getByRole('button', { name: 'Rotate' }));

    const cancel = screen.getByRole('button', { name: 'Cancel' });
    expect(cancel).toHaveAttribute('aria-disabled', 'true');
    await user.click(cancel);
    const dialog = screen.getByRole('dialog');
    if (!(dialog instanceof HTMLDialogElement)) throw new Error('No dialog');
    dialog.close();
    await router.navigate('/');
    expect(router.state.location.pathname).toBe(detail);

    release();
    expect(
      await screen.findByRole('dialog', { name: 'Signing secret' }),
    ).toHaveTextContent(SECRET);
  });

  it('lets a failed request be left', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/endpoints/:id/rotate-secret`, () =>
        apiError(429, 'Too many requests', { 'Retry-After': '20' }),
      ),
    );
    const { router, user } = renderApp(detail);
    await user.click(
      await screen.findByRole('button', { name: 'Rotate secret' }),
    );
    await user.click(screen.getByRole('button', { name: 'Rotate' }));

    expect(await screen.findByText(/Try again in 20s/)).toBeInTheDocument();
    await router.navigate('/');
    expect(router.state.location.pathname).toBe('/');
  });

  it('does not create twice', async () => {
    fakeBackend({ signedIn: true });
    const { held, release } = gate();
    let posts = 0;
    server.use(
      http.post(`${API}/endpoints`, async () => {
        posts += 1;
        await held;
        return HttpResponse.json(
          { ...endpoint, secret: SECRET },
          { status: 201 },
        );
      }),
    );
    const { router, user } = renderApp('/endpoints/new');
    await user.type(await screen.findByLabelText('URL'), endpoint.url);
    await user.type(screen.getByLabelText('Event types'), 'a.b');
    const submit = screen.getByRole('button', { name: 'Create endpoint' });
    await user.click(submit);
    await user.click(submit);
    // Nor can the page be left while the secret is on its way.
    await router.navigate('/');
    expect(router.state.location.pathname).toBe('/endpoints/new');
    release();

    await screen.findByRole('dialog');
    expect(posts).toBe(1);
    await waitFor(() => {
      expect(submit).toHaveTextContent('Create endpoint');
    });
    expect(submit).toHaveAttribute('aria-disabled', 'true');
    await user.click(submit);
    expect(posts).toBe(1);
  });
});

describe('session and cache', () => {
  it('still reveals the secret when the session had to be renewed', async () => {
    const backend = fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/endpoints`, () =>
        backend.state.signedIn
          ? HttpResponse.json({ ...endpoint, secret: SECRET }, { status: 201 })
          : backend.unauthorized(),
      ),
    );
    const { user } = renderApp('/endpoints/new');
    await user.type(await screen.findByLabelText('URL'), endpoint.url);
    await user.type(screen.getByLabelText('Event types'), 'a.b');
    backend.state.signedIn = false;
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    expect(await screen.findByRole('dialog')).toHaveTextContent(SECRET);
    expect(backend.count('POST /auth/demo-session')).toBe(1);
  });

  it('removes the endpoint from the page on sign out', async () => {
    fakeBackend({ signedIn: true });
    const { user } = renderApp(detail);
    await screen.findByRole('button', { name: 'Delete' });

    await signOut(user);

    await waitFor(() => {
      expect(document.body).not.toHaveTextContent(endpoint.url);
    });
  });

  it('reads the endpoint again after a rotation', async () => {
    const backend = fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/endpoints/:id/rotate-secret`, () =>
        HttpResponse.json({ ...endpoint, secret: SECRET }),
      ),
    );
    const { user } = renderApp(detail);
    await user.click(
      await screen.findByRole('button', { name: 'Rotate secret' }),
    );
    const before = backend.count(`GET ${detail}`);
    await user.click(screen.getByRole('button', { name: 'Rotate' }));

    await waitFor(() => {
      expect(backend.count(`GET ${detail}`)).toBeGreaterThan(before);
    });
  });

  it('reads the list again after a creation', async () => {
    const backend = fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/endpoints`, () =>
        HttpResponse.json({ ...endpoint, secret: SECRET }, { status: 201 }),
      ),
    );
    const { user } = renderApp('/endpoints/new');
    await user.type(await screen.findByLabelText('URL'), endpoint.url);
    await user.type(screen.getByLabelText('Event types'), 'a.b');
    await waitFor(() => {
      expect(backend.count('GET /endpoints?')).toBe(1);
    });
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));

    await waitFor(() => {
      expect(backend.count('GET /endpoints?')).toBe(2);
    });
  });
});

describe('editing against a changing endpoint', () => {
  it('does not turn a refetch into an edit', async () => {
    fakeBackend({ signedIn: true });
    const { read: cached, clients } = spyOnQueryClientWithAccess();
    const bodies: unknown[] = [];
    let current = endpoint;
    server.use(
      http.get(`${API}/endpoints/:id`, () => HttpResponse.json(current)),
      http.patch(`${API}/endpoints/:id`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(current);
      }),
    );
    const { user } = renderApp(`${detail}/edit`);
    const description = await screen.findByLabelText('Description (optional)');
    // Makes the cached copy stale, as time passing would.
    await clients.at(-1)?.invalidateQueries({ refetchType: 'none' });

    current = { ...endpoint, url: 'https://someone.else.example.com/' };
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await waitFor(() => {
      expect(cached()).toContain('someone.else');
    });
    await user.type(description, '!');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(bodies).toEqual([{ description: 'Order events!' }]);
    });
    focusManager.setFocused(undefined);
  });

  it('leaves an empty description alone', async () => {
    fakeBackend({ signedIn: true });
    let patches = 0;
    server.use(
      http.get(`${API}/endpoints/:id`, () =>
        HttpResponse.json({ ...endpoint, description: '' }),
      ),
      http.patch(`${API}/endpoints/:id`, () => {
        patches += 1;
        return HttpResponse.json(endpoint);
      }),
    );
    const { router, user } = renderApp(`${detail}/edit`);

    await user.click(
      await screen.findByRole('button', { name: 'Save changes' }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(detail);
    });
    expect(patches).toBe(0);
  });
});

describe('requests that cannot succeed', () => {
  it.each([
    [400, 'Validation failed (uuid is expected)'],
    [404, 'Endpoint not found'],
  ])('shows a %i as a missing endpoint', async (status, message) => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/endpoints/:id`, () => apiError(status, message)),
    );
    renderApp('/endpoints/abc');

    expect(await screen.findByText(/does not exist/)).toBeVisible();
  });

  it.each(['1e20', '-1', 'x'])('reads page=%s as the first', async (page) => {
    const backend = fakeBackend({ signedIn: true });
    renderApp(`/endpoints?page=${page}`);

    await screen.findByRole('table');
    expect(backend.calls).toContain('GET /endpoints?page=1&limit=20');
  });

  it('fails a rotation at once when offline, and allows leaving', async () => {
    fakeBackend({ signedIn: true });
    const { router, user } = renderApp(detail);
    await user.click(
      await screen.findByRole('button', { name: 'Rotate secret' }),
    );
    server.use(
      http.post(`${API}/endpoints/:id/rotate-secret`, () =>
        HttpResponse.error(),
      ),
    );
    onlineManager.setOnline(false);

    await user.click(screen.getByRole('button', { name: 'Rotate' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not reach the backend',
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await router.navigate('/endpoints');
    expect(router.state.location.pathname).toBe('/endpoints');
    onlineManager.setOnline(true);
  });
});

describe('a backend that stops answering reads', () => {
  const hang = () =>
    http.get(`${API}/endpoints/:id`, async () => {
      await delay('infinite');
      return HttpResponse.json(endpoint);
    });

  it('does not keep a failed rotation pending', async () => {
    fakeBackend({ signedIn: true });
    const { user } = renderApp(detail);
    await user.click(
      await screen.findByRole('button', { name: 'Rotate secret' }),
    );
    server.use(
      hang(),
      http.post(`${API}/endpoints/:id/rotate-secret`, () =>
        apiError(409, 'The secret was rotated concurrently'),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Rotate' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('concurrently');
  });

  it('does not keep a saved edit on the form', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.patch(`${API}/endpoints/:id`, () => HttpResponse.json(endpoint)),
      http.get(`${API}/endpoints`, async ({ request }) => {
        if (isProbe(request)) return;
        await delay('infinite');
        return HttpResponse.json({});
      }),
    );
    const { router, user } = renderApp(`${detail}/edit`);
    await user.type(
      await screen.findByLabelText('Description (optional)'),
      '!',
    );

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(detail);
    });
  });
});

describe('what the pages show over time', () => {
  it('fills the edit form with what the server has now', async () => {
    fakeBackend({ signedIn: true });
    const { router, user } = renderApp(detail);
    await screen.findByRole('button', { name: 'Edit' });
    server.use(
      http.get(`${API}/endpoints/:id`, () =>
        HttpResponse.json({ ...endpoint, isActive: false }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Edit' }));

    expect(await screen.findByLabelText('Active')).not.toBeChecked();
    expect(router.state.location.pathname).toBe(`${detail}/edit`);
  });

  it('drops the grace notice when the period ends', async () => {
    fakeBackend({ signedIn: true });
    const graceEnd = new Date(Date.now() + 2000).toISOString();
    server.use(
      http.get(`${API}/endpoints/:id`, () =>
        HttpResponse.json({ ...endpoint, previousSecretExpiresAt: graceEnd }),
      ),
    );
    renderApp(detail);
    await screen.findByText(/keeps signing until/);

    await waitFor(
      () => {
        expect(screen.queryByText(/keeps signing until/)).toBeNull();
      },
      { timeout: 4000 },
    );
  });
});
