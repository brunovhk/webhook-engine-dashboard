import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { attempts, eventList, failedEvent } from '../../test/fixtures';
import { renderApp } from '../../test/render';
import { API, fakeBackend, server } from '../../test/server';

/** Lets timers be moved while requests still resolve. */
const useClock = () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
};

function count(status: 'PROCESSING' | 'FAILED', listed = status) {
  const requests = { attempts: 0, list: 0 };
  server.use(
    http.get(`${API}/events/:id/attempts`, () => {
      requests.attempts += 1;
      return HttpResponse.json({
        ...attempts,
        event: { ...attempts.event, status },
      });
    }),
    http.get(`${API}/events`, () => {
      requests.list += 1;
      return HttpResponse.json({
        data: [{ ...failedEvent, status: listed }],
        meta: { ...eventList.meta, total: 40, totalPages: 2 },
      });
    }),
  );
  return requests;
}

describe('live updates', () => {
  it.each([
    ['PROCESSING', 'PROCESSING', true],
    // The attempts were read first: one side behind keeps the polling.
    ['PROCESSING', 'FAILED', true],
    ['FAILED', 'FAILED', false],
  ] as const)(
    'inspector with %s attempts and a %s list polls: %s',
    async (history, listed, polls) => {
      useClock();
      fakeBackend({ signedIn: true });
      const requests = count(history, listed);
      renderApp(`/events/${failedEvent.id}`);
      await screen.findByRole('list', { name: 'Attempts' });

      await vi.advanceTimersByTimeAsync(11_000);

      expect(requests.attempts > 1).toBe(polls);
    },
  );

  it.each([
    ['', true],
    ['?page=2', false],
  ])('stream at "%s" polls: %s', async (search, polls) => {
    useClock();
    fakeBackend({ signedIn: true });
    const requests = count('FAILED');
    renderApp(`/events${search}`);
    await screen.findByRole('table');

    await vi.advanceTimersByTimeAsync(11_000);

    expect(requests.list > 1).toBe(polls);
  });
});

describe('live toggle', () => {
  it.each([
    ['/events', 'events'],
    ['/dlq', 'dlq'],
  ])('%s polls until Live is switched off', async (path, route) => {
    useClock();
    fakeBackend({ signedIn: true });
    let reads = 0;
    server.use(
      http.get(`${API}/${route}`, () => {
        reads += 1;
        return HttpResponse.json({ data: [], meta: eventList.meta });
      }),
    );
    renderApp(path);
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    await vi.waitFor(() => screen.getByRole('checkbox', { name: 'Live' }));
    await vi.advanceTimersByTimeAsync(11_000);
    expect(reads).toBeGreaterThan(1);

    await user.click(screen.getByRole('checkbox', { name: 'Live' }));
    const before = reads;
    await vi.advanceTimersByTimeAsync(11_000);

    expect(reads).toBe(before);
  });
});
