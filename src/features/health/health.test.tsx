import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '../../test/render';
import { API, fakeBackend, server } from '../../test/server';
import { HEALTH_INTERVAL_MS } from './useHealth';

/** The header indicator: its own text is just the status word. */
const status = (label: string) => screen.findByText(label, { selector: 'p' });

describe('backend health', () => {
  it('shows a healthy backend without a banner', async () => {
    fakeBackend({ signedIn: true });
    renderApp();

    expect(await status('healthy')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('names the dependency that is down on 503', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/health`, () =>
        HttpResponse.json(
          { status: 'error', checks: { postgres: 'up', redis: 'down' } },
          { status: 503 },
        ),
      ),
    );
    renderApp();

    expect(await status('degraded')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The backend is degraded: Redis is down.',
    );
  });

  it.each([
    [
      'the empty 502 of the proxy',
      () => new HttpResponse(null, { status: 502 }),
    ],
    ['a network failure', () => HttpResponse.error()],
    ['an unexpected 200', () => HttpResponse.text('<html></html>')],
  ])('replaces a previous healthy answer after %s', async (_name, failure) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend({ signedIn: true });
    renderApp();
    expect(await status('healthy')).toBeInTheDocument();

    server.use(http.get(`${API}/health`, failure));
    await act(() => vi.advanceTimersByTimeAsync(HEALTH_INTERVAL_MS));

    expect(await status('unreachable')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('cannot be reached');
  });

  it('stays unreachable while retrying after a failure at load', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/health`, () => new HttpResponse(null, { status: 502 })),
    );
    renderApp();
    expect(await status('unreachable')).toBeInTheDocument();

    server.use(
      http.get(`${API}/health`, () => new Promise<never>(() => undefined)),
    );
    await act(() => vi.advanceTimersByTimeAsync(HEALTH_INTERVAL_MS));

    expect(screen.getByRole('alert')).toHaveTextContent('cannot be reached');
    expect(screen.queryByText('checking', { selector: 'p' })).toBeNull();
  });

  it('gives the health check a time limit', async () => {
    fakeBackend({ signedIn: true });
    // Only the health check's limit expires at once.
    const real = AbortSignal.timeout.bind(AbortSignal);
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockImplementation((ms) =>
        ms === 5000 ? AbortSignal.abort() : real(ms),
      );
    renderApp();

    expect(await status('unreachable')).toBeInTheDocument();
    expect(timeout).toHaveBeenCalledWith(5000);
  });

  it('keeps checking when the browser says it is offline', async () => {
    fakeBackend({ signedIn: true });
    onlineManager.setOnline(false);
    try {
      renderApp();
      expect(await status('healthy')).toBeInTheDocument();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('does not poll while the tab is hidden', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const backend = fakeBackend({ signedIn: true });
    renderApp();
    expect(await status('healthy')).toBeInTheDocument();
    const before = backend.calls.length;

    act(() => {
      focusManager.setFocused(false);
    });
    await act(() => vi.advanceTimersByTimeAsync(HEALTH_INTERVAL_MS * 4));
    expect(backend.calls).toHaveLength(before);

    act(() => {
      focusManager.setFocused(undefined);
    });
  });
});
