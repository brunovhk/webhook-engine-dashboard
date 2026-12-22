import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, screen, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { emptyMetrics, eventList, metrics } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, fakeBackend, server, signOut } from '../../test/server';
import { EVENTS_INTERVAL_MS, METRICS_INTERVAL_MS } from './queries';

/** The value shown next to a KPI label. */
async function kpi(label: string) {
  const term = await screen.findByText(label, { selector: 'dt' });
  return term.nextElementSibling?.firstElementChild;
}

const errorBody = (statusCode: number, message: string) =>
  HttpResponse.json(
    { statusCode, message, error: 'Error' },
    { status: statusCode, headers: { 'Retry-After': '12' } },
  );

describe('Overview', () => {
  it('starts a session and shows KPIs, breakdown and recent events', async () => {
    const backend = fakeBackend({ expired: true });
    renderApp();

    expect(await kpi('Total deliveries')).toHaveTextContent('1,234');
    expect(await kpi('Success rate')).toHaveTextContent('98.0%');
    expect(await kpi('Failure rate')).toHaveTextContent('2.0%');
    expect(await kpi('Average latency')).toHaveTextContent('87 ms');
    expect(await kpi('Queue depth')).toHaveTextContent('12');
    expect(await kpi('DLQ count')).toHaveTextContent('31');

    const table = await screen.findByRole('table', {
      name: 'Deliveries by status',
    });
    expect(
      within(table).getByRole('row', { name: 'Dead-lettered 20' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('order.created')).toBeInTheDocument();
    expect(screen.getByText('Partially failed')).toBeInTheDocument();
    expect(backend.count('POST /auth/demo-session')).toBe(1);
  });

  it('shows "No data" for null rates and empty states', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/metrics/summary`, () => HttpResponse.json(emptyMetrics)),
      http.get(`${API}/events`, () =>
        HttpResponse.json({ ...eventList, data: [] }),
      ),
    );
    renderApp();

    for (const label of ['Success rate', 'Failure rate', 'Average latency']) {
      expect(await kpi(label)).toHaveTextContent('No data');
    }
    expect(
      await screen.findByText('No deliveries in this window.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('No events yet.')).toBeInTheDocument();
  });

  it('shows the error after one retry and recovers on demand', async () => {
    fakeBackend({ signedIn: true });
    let calls = 0;
    server.use(
      http.get(`${API}/metrics/summary`, () => {
        calls += 1;
        return errorBody(500, 'Unexpected failure');
      }),
    );
    const { user } = renderApp();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Unexpected failure');
    expect(calls).toBe(2);

    server.resetHandlers();
    fakeBackend({ signedIn: true });
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await kpi('Total deliveries')).toHaveTextContent('1,234');
  });

  it.each([403, 409])('does not retry a %i', async (code) => {
    fakeBackend({ signedIn: true });
    let calls = 0;
    server.use(
      http.get(`${API}/metrics/summary`, () => {
        calls += 1;
        return errorBody(code, `Refused ${String(code)}`);
      }),
    );
    renderApp();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Refused ${String(code)}`,
    );
    expect(calls).toBe(1);
  });

  it('counts down a 429 in a single toast', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/metrics/summary`, () => errorBody(429, 'Slow down')),
      http.get(`${API}/events`, () => errorBody(429, 'Slow down')),
    );
    renderApp();

    expect(
      await screen.findByText('Too many requests. Try again in 12s.'),
    ).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(3000));

    expect(screen.getAllByText(/Too many requests\./)).toHaveLength(1);
    expect(screen.getByText(/Try again in [89]s/)).toBeInTheDocument();
  });

  it('counts down when starting the session is rate limited', async () => {
    const backend = fakeBackend({ expired: true });
    let starts = 0;
    server.use(
      http.post(`${API}/auth/demo-session`, () => {
        starts += 1;
        return errorBody(429, 'Too many requests');
      }),
    );
    renderApp();

    expect(
      await screen.findByText('Too many requests. Try again in 12s.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Too many new sessions/)).toBeInTheDocument();
    expect(starts).toBe(1);
    expect(backend.count('GET /events')).toBe(1);
  });

  it('returns to the entrance when the demo has been disabled', async () => {
    fakeBackend({ expired: true });
    server.use(
      http.post(`${API}/auth/demo-session`, () => errorBody(404, 'Not Found')),
    );
    const { router } = renderApp();

    expect(
      await screen.findByText(/live demo is disabled/),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(
      screen.getByRole('button', { name: 'Enter live demo' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('signs out, drops the data and recovers with a new session', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');

    await signOut(user);

    expect(await screen.findByText(/You signed out/)).toBeInTheDocument();
    expect(screen.queryByText('order.created')).not.toBeInTheDocument();
    expect(backend.count('POST /auth/demo-session')).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Enter live demo' }));

    expect(await kpi('Total deliveries')).toHaveTextContent('1,234');
    expect(backend.count('POST /auth/demo-session')).toBe(1);
  });

  it('requests the selected window and keeps it in the URL', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user, router } = renderApp();
    await kpi('Total deliveries');

    await user.click(screen.getByRole('button', { name: 'Last 7d' }));

    expect(router.state.location.search).toBe('?window=7d');
    await vi.waitFor(() => {
      expect(backend.count('GET /metrics/summary')).toBe(2);
    });
    const last = backend.calls
      .filter((call) => call.startsWith('GET /metrics'))
      .at(-1);
    const from = new URL(last?.slice(4) ?? '', API).searchParams.get('from');
    const age = Date.now() - Date.parse(from ?? '');
    expect(age / 3_600_000).toBeCloseTo(7 * 24, 0);
  });

  it('validates and applies a custom range', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    await user.click(screen.getByRole('button', { name: 'Custom' }));

    await user.type(screen.getByLabelText('From'), '2026-01-02T00:00');
    await user.type(screen.getByLabelText('To'), '2026-01-01T00:00');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      '"To" must be after "From"',
    );
    expect(backend.count('GET /metrics/summary')).toBe(1);

    await user.clear(screen.getByLabelText('To'));
    await user.type(screen.getByLabelText('To'), '2026-01-03T00:00');
    await user.click(screen.getByRole('button', { name: 'Apply' }));

    await vi.waitFor(() => {
      expect(backend.calls.at(-1)).toContain(
        `to=${encodeURIComponent(new Date('2026-01-03T00:00').toISOString())}`,
      );
    });
  });

  it('says when a refresh finished, even if nothing changed', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText(/^Updated at /)).toBeInTheDocument();
    expect(backend.count('GET /metrics/summary')).toBe(2);
  });

  it('does not claim an update when the refresh failed', async () => {
    fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    server.use(
      http.get(`${API}/metrics/summary`, () =>
        errorBody(500, 'Unexpected failure'),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(
      await screen.findByText('Could not refresh.', undefined, {
        timeout: 4000,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Updated at /)).not.toBeInTheDocument();
    // The old numbers stay on screen.
    expect(await kpi('Total deliveries')).toHaveTextContent('1,234');
  });

  it('does not claim an update while offline', async () => {
    fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    act(() => {
      onlineManager.setOnline(false);
    });

    try {
      await user.click(screen.getByRole('button', { name: 'Refresh' }));
      expect(await screen.findByText('Could not refresh.')).toBeInTheDocument();
    } finally {
      // Kept by the library between tests.
      act(() => {
        onlineManager.setOnline(true);
      });
    }
  });

  it('takes the refresh message down after a while', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await screen.findByText(/^Updated at /);

    await act(() => vi.advanceTimersByTimeAsync(6000));

    expect(screen.queryByText(/^Updated at /)).not.toBeInTheDocument();
  });

  it('leads from the dead letter count to the queue', async () => {
    fakeBackend({ signedIn: true });
    renderApp();

    expect(
      await screen.findByRole('link', { name: 'Review dead letters' }),
    ).toHaveAttribute('href', '/dlq');
  });

  it('ignores a second click while refreshing', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    server.use(
      http.get(`${API}/metrics/summary`, async () => {
        backend.calls.push('slow metrics');
        await delay(200);
        return HttpResponse.json(metrics);
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await user.click(screen.getByRole('button', { name: 'Refreshing…' }));

    expect(await screen.findByText(/^Updated at /)).toBeInTheDocument();
    expect(backend.count('slow metrics')).toBe(1);
  });

  it('polls only while live and visible', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    const metricsCalls = () => backend.count('GET /metrics/summary');
    const wait = () =>
      act(() => vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS));

    await wait();
    expect(metricsCalls()).toBe(2);

    act(() => {
      focusManager.setFocused(false);
    });
    await wait();
    expect(metricsCalls()).toBe(2);
    act(() => {
      focusManager.setFocused(undefined);
    });
    await vi.waitFor(() => {
      expect(metricsCalls()).toBe(3);
    });

    await user.click(screen.getByRole('checkbox', { name: 'Live' }));
    await wait();
    expect(metricsCalls()).toBe(3);

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await vi.waitFor(() => {
      expect(metricsCalls()).toBe(4);
    });
  });

  const never = () => new Promise<never>(() => undefined);

  it('keeps the errors in place while polling after a failure at load', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/metrics/summary`, () => errorBody(403, 'No metrics')),
      http.get(`${API}/events`, () => errorBody(403, 'No events')),
    );
    renderApp();
    await screen.findByText(/No metrics/);
    await screen.findByText(/No events/);

    server.use(
      http.get(`${API}/metrics/summary`, never),
      http.get(`${API}/events`, never),
    );
    await act(() => vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS));

    expect(screen.getByText(/No metrics/)).toBeInTheDocument();
    expect(screen.getByText(/No events/)).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: /Loading/ })).toBeNull();
  });

  it('stops asking while signing out and forgets the old data', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const backend = fakeBackend({ signedIn: true });
    let finishLogout: () => void = () => undefined;
    server.use(
      http.post(`${API}/auth/logout`, async () => {
        await new Promise<void>((resolve) => {
          finishLogout = resolve;
        });
        backend.state.signedIn = false;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user } = renderApp();
    await kpi('Total deliveries');
    await screen.findByText('order.created');
    const badge = screen.getByRole('button', { name: 'Demo session' });

    await signOut(user);
    const before = backend.calls.filter((call) => !call.includes('health'));
    await act(() => vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS * 3));
    expect(backend.calls.filter((call) => !call.includes('health'))).toEqual(
      before,
    );
    expect(badge).toHaveFocus();
    act(() => {
      finishLogout();
    });
    await screen.findByText(/You signed out/);

    server.use(
      http.get(`${API}/metrics/summary`, never),
      http.get(`${API}/events`, never),
    );
    await user.click(screen.getByRole('button', { name: 'Enter live demo' }));

    expect(
      await screen.findByRole('status', { name: 'Loading metrics' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Total deliveries')).not.toBeInTheDocument();
    expect(screen.queryByText('order.created')).not.toBeInTheDocument();
  });

  it('reads each list once after entering again', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    await signOut(user);
    await screen.findByText(/You signed out/);
    backend.calls.length = 0;

    await user.click(screen.getByRole('button', { name: 'Enter live demo' }));
    await kpi('Total deliveries');
    await screen.findByText('order.created');

    expect(backend.count('GET /metrics/summary')).toBe(1);
    expect(backend.count('GET /events')).toBe(1);
  });

  it('reloads failed data as soon as a session can be started', async () => {
    fakeBackend({ expired: true });
    server.use(
      http.post(`${API}/auth/demo-session`, () => errorBody(500, 'Broken')),
    );
    const { user } = renderApp();
    await user.click(await screen.findByRole('checkbox', { name: 'Live' }));
    await screen.findByText('Could not start a demo session.');
    await screen.findByText(/Could not load metrics/);

    server.resetHandlers();
    fakeBackend({ expired: true });
    const notice = screen.getByText('Could not start a demo session.');
    await user.click(
      within(notice.parentElement ?? document.body).getByRole('button', {
        name: 'Try again',
      }),
    );

    expect(await kpi('Total deliveries')).toHaveTextContent('1,234');
  });

  it('polls events, and with Live off ignores window focus', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');
    await screen.findByText('order.created');
    const events = () => backend.count('GET /events');

    await act(() => vi.advanceTimersByTimeAsync(EVENTS_INTERVAL_MS));
    expect(events()).toBe(2);

    await user.click(screen.getByRole('checkbox', { name: 'Live' }));
    await act(() => vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS));
    act(() => {
      focusManager.setFocused(false);
    });
    act(() => {
      focusManager.setFocused(undefined);
    });
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(events()).toBe(2);
    expect(backend.count('GET /metrics/summary')).toBe(1);

    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await vi.waitFor(() => {
      expect(events()).toBe(3);
    });
  });

  it('closes the custom range when the URL goes back to the default', async () => {
    fakeBackend({ signedIn: true });
    const { router } = renderApp(
      '/?window=custom&from=2026-01-01T00:00:00.000Z&to=2026-01-02T00:00:00.000Z',
    );
    expect(await screen.findByLabelText('From')).not.toHaveValue('');

    await act(() => router.navigate('/'));

    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 24h' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('keeps a closed rate limit toast closed, with the button unavailable', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend({ expired: true });
    server.use(
      http.post(`${API}/auth/demo-session`, () => errorBody(429, 'Slow down')),
    );
    const { user } = renderApp();
    await screen.findByText(/Too many requests\./);
    const notice = screen.getByText(/Too many new sessions/).parentElement;
    const button = within(notice ?? document.body).getByRole('button', {
      name: 'Try again',
    });
    expect(button).toHaveAttribute('aria-disabled', 'true');

    await user.click(screen.getByRole('button', { name: 'Close toast' }));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.queryByText(/Too many requests\./)).not.toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(button).toHaveAttribute('aria-disabled', 'false');
  });
});
