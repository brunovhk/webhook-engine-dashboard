import { focusManager } from '@tanstack/react-query';
import { act, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { emptyMetrics, eventList } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, fakeBackend, server } from '../../test/server';
import { METRICS_INTERVAL_MS } from './queries';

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
    const backend = fakeBackend();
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
    expect(screen.getByText('Demo session active.')).toBeInTheDocument();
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
    const backend = fakeBackend();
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

  it('explains a disabled demo and stops asking', async () => {
    fakeBackend();
    server.use(
      http.post(`${API}/auth/demo-session`, () => errorBody(404, 'Not Found')),
    );
    renderApp();

    expect(
      await screen.findByText(/live demo is disabled/),
    ).toBeInTheDocument();
    expect(
      screen.getByText('There is no data to show without a demo session.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'New Demo Session' }),
    ).not.toBeInTheDocument();
  });

  it('signs out, drops the data and recovers with a new session', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp();
    await kpi('Total deliveries');

    await user.click(screen.getByRole('button', { name: 'Sign Out' }));

    expect(await screen.findByText(/You signed out/)).toBeInTheDocument();
    expect(screen.queryByText('order.created')).not.toBeInTheDocument();
    expect(backend.count('POST /auth/demo-session')).toBe(0);

    await user.click(screen.getByRole('button', { name: 'New Demo Session' }));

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
});
