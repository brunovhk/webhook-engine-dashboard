import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { StrictMode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../../app/providers';
import { routes } from '../../app/router';
import { SESSION_CHANNEL } from '../../app/SessionSync';
import { endpoint } from '../../test/fixtures';
import { renderApp, renderSignedIn } from '../../test/render';
import { API, apiError, fakeBackend, server, signOut } from '../../test/server';
import { returnPath } from './return-path';

const enterButton = () =>
  screen.findByRole('button', { name: 'Enter live demo' });

/** A second tab, as far as the channel can tell. */
function otherTab() {
  const channel = new BroadcastChannel(SESSION_CHANNEL);
  const heard: unknown[] = [];
  channel.onmessage = (event: MessageEvent<unknown>) => {
    heard.push(event.data);
  };
  return { channel, heard };
}

describe('entrance', () => {
  it('sends a visitor without a session to the login page and back', async () => {
    const backend = fakeBackend();
    const { user, router } = renderApp('/dlq?eventType=order.created');

    const button = await enterButton();
    expect(router.state.location.pathname).toBe('/login');
    // Nothing is started until asked for.
    expect(backend.count('POST /auth/demo-session')).toBe(0);
    expect(screen.queryByRole('navigation')).toBeNull();

    await user.click(button);

    await screen.findByRole('navigation', { name: 'Main' });
    expect(router.state.location.pathname).toBe('/dlq');
    expect(router.state.location.search).toBe('?eventType=order.created');
    expect(backend.count('POST /auth/demo-session')).toBe(1);
  });

  it('skips the login page for a visitor with a session', async () => {
    fakeBackend({ signedIn: true });
    const { router } = renderApp('/login');

    await screen.findByRole('navigation', { name: 'Main' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('checks the session once, also in strict mode', async () => {
    const backend = fakeBackend({ signedIn: true });
    const router = createMemoryRouter(routes, { initialEntries: ['/dlq'] });
    render(
      <StrictMode>
        <AppProviders>
          <RouterProvider router={router} />
        </AppProviders>
      </StrictMode>,
    );

    await screen.findByRole('navigation', { name: 'Main' });
    expect(backend.count('PROBE')).toBe(1);
  });

  it('does not forget the failure when an address is typed', async () => {
    const backend = fakeBackend();
    server.use(
      http.post(`${API}/auth/demo-session`, () => apiError(500, 'Broken')),
    );
    const { user, router } = renderApp('/login');
    await user.click(await enterButton());
    await screen.findByText('Could not start a demo session.');

    await act(() => router.navigate('/endpoints'));

    expect(await enterButton()).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(backend.count('GET /endpoints')).toBe(0);
  });

  it('waits out a rate limit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fakeBackend();
    let posts = 0;
    server.use(
      http.post(`${API}/auth/demo-session`, () => {
        posts += 1;
        return apiError(429, 'Slow down', { 'Retry-After': '12' });
      }),
    );
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    renderApp('/login');
    const button = await enterButton();

    await user.click(button);
    await screen.findByText(/Too many new sessions/);
    expect(screen.getByText(/Available again in 1[12]s/)).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByText(/Available again in [89]s/)).toBeInTheDocument();
    await user.click(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(posts).toBe(1);

    await act(() => vi.advanceTimersByTimeAsync(12_000));
    expect(button).toHaveAttribute('aria-disabled', 'false');
  });

  it('offers a retry when the session cannot be checked', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(
        `${API}/endpoints`,
        () => new HttpResponse(null, { status: 502 }),
        { once: true },
      ),
    );
    const { user, router } = renderApp('/dlq');

    await screen.findByRole('heading', {
      name: 'The backend cannot be reached',
    });
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await screen.findByRole('navigation', { name: 'Main' });
    expect(router.state.location.pathname).toBe('/dlq');
  });

  it('starts over after signing out', async () => {
    fakeBackend({ signedIn: true });
    const { user, router } = await renderSignedIn('/dlq');

    await signOut(user);
    await user.click(await enterButton());

    await screen.findByRole('navigation', { name: 'Main' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('stays signed in, and says so, when the logout fails', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/auth/logout`, () => apiError(500, 'Broken'), {
        once: true,
      }),
    );
    const { user, router } = await renderSignedIn('/dlq');

    await signOut(user);
    expect(
      await screen.findByText('Sign out failed. Your session is still valid.'),
    ).toBeVisible();
    expect(router.state.location.pathname).toBe('/dlq');

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await enterButton()).toBeInTheDocument();
  });

  it('moves the focus along when entering and leaving', async () => {
    fakeBackend();
    const { user } = renderApp('/login');

    await user.click(await enterButton());
    await screen.findByRole('navigation', { name: 'Main' });
    expect(screen.getByRole('main')).toHaveFocus();

    await signOut(user);
    await enterButton();
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveFocus();
    expect(heading).toHaveAccessibleDescription('You signed out.');
  });

  it('retries the sign out, not a session, after both failed', async () => {
    const backend = fakeBackend({ expired: true });
    server.use(
      http.post(`${API}/auth/demo-session`, () => apiError(500, 'Broken')),
      http.post(`${API}/auth/logout`, () => apiError(500, 'Broken'), {
        once: true,
      }),
    );
    const { user } = await renderSignedIn();
    await screen.findByText('Could not start a demo session.');

    await signOut(user);
    await screen.findByText('Sign out failed. Try again.');
    const notice = screen.getByText(
      'Sign out failed. Try again.',
    ).parentElement;
    await user.click(
      within(notice ?? document.body).getByRole('button', {
        name: 'Try again',
      }),
    );

    await enterButton();
    expect(backend.count('POST /auth/logout')).toBe(1);
  });

  it('closes the header menu on Escape, returning focus', async () => {
    fakeBackend({ signedIn: true });
    const { user } = await renderSignedIn();
    const badge = screen.getByRole('button', { name: 'Demo session' });

    await user.click(badge);
    expect(badge).toHaveAttribute('aria-expanded', 'true');
    await user.tab();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    expect(badge).toHaveFocus();

    await user.click(badge);
    await user.click(screen.getByRole('heading', { level: 1 }));
    expect(badge).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('several tabs', () => {
  it('tells the other tabs about a sign out', async () => {
    fakeBackend({ signedIn: true });
    const { channel, heard } = otherTab();
    const { user } = await renderSignedIn();

    await signOut(user);

    await waitFor(() => {
      expect(heard).toEqual(['signing-out', 'signed-out']);
    });
    channel.close();
  });

  it('follows a sign out made elsewhere without asking for a session', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { channel, heard } = otherTab();
    const { router } = await renderSignedIn('/endpoints');
    await screen.findByText(endpoint.url);

    channel.postMessage('signing-out');
    await screen.findByText('Signing out…');
    backend.state.signedIn = false;
    channel.postMessage('signed-out');

    await enterButton();
    expect(router.state.location.pathname).toBe('/login');
    expect(backend.count('POST /auth/demo-session')).toBe(0);
    expect(backend.count('POST /auth/logout')).toBe(0);
    // Never passed on.
    expect(heard).toEqual([]);
    channel.close();
  });

  it('leaves even while a signing secret is on screen', async () => {
    fakeBackend({ signedIn: true });
    server.use(
      http.post(`${API}/endpoints`, () =>
        HttpResponse.json(
          { ...endpoint, secret: 'whsec_shown-once' },
          { status: 201 },
        ),
      ),
    );
    const { channel } = otherTab();
    const { user, router } = await renderSignedIn('/endpoints/new');
    await user.type(await screen.findByLabelText('URL'), endpoint.url);
    await user.type(screen.getByLabelText('Event types'), 'a.b');
    await user.click(screen.getByRole('button', { name: 'Create endpoint' }));
    await screen.findByText('whsec_shown-once');

    channel.postMessage('signed-out');

    await enterButton();
    expect(router.state.location.pathname).toBe('/login');
    expect(document.body).not.toHaveTextContent('whsec_');
    channel.close();
  });

  it('ignores anything else on the channel', async () => {
    fakeBackend({ signedIn: true });
    const { channel } = otherTab();
    await renderSignedIn('/dlq');

    // While waiting on another tab, any accepted message but these two would
    // end the wait.
    channel.postMessage('signing-out');
    await screen.findByText('Signing out…');
    channel.postMessage({ type: 'signed-out' });
    channel.postMessage('hello');
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));

    expect(screen.getByText('Signing out…')).toBeVisible();
    channel.close();
  });
});

describe('return path', () => {
  it.each([
    [{ from: '/events?page=2' }, '/events?page=2'],
    [{ from: '//evil.example' }, '/'],
    [{ from: '/\\evil.example' }, '/'],
    [{ from: 'https://evil.example' }, '/'],
    [{ from: '/login' }, '/'],
    [{ from: 4 }, '/'],
    [null, '/'],
  ])('reads %j as %s', (state, expected) => {
    expect(returnPath(state)).toBe(expected);
  });
});
