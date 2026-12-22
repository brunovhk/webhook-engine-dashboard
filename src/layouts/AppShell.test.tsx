import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../app/providers';
import { routes } from '../app/router';

function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { user: userEvent.setup(), router };
}

const heading = (name: string) =>
  screen.getByRole('heading', { level: 1, name });

describe('AppShell', () => {
  it('renders the navigation, header placeholders and overview page', () => {
    renderApp();

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link')).toHaveLength(5);
    expect(screen.getByText('Backend status: unknown')).toBeInTheDocument();
    expect(heading('Overview')).toBeInTheDocument();
  });

  it.each(['Endpoints', 'Events', 'DLQ', 'Playground', 'Overview'])(
    'navigates to %s and marks it as current',
    async (label) => {
      const { user } = renderApp(label === 'Overview' ? '/dlq' : '/');

      await user.click(screen.getByRole('link', { name: label }));

      expect(heading(label)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: label })).toHaveAttribute(
        'aria-current',
        'page',
      );
    },
  );

  it('shows a not found page for unknown routes', () => {
    renderApp('/nope');

    expect(heading('Page not found')).toBeInTheDocument();
  });

  it('closes the mobile drawer on Escape and restores focus', async () => {
    const { user } = renderApp();
    const open = screen.getByRole('button', { name: 'Open navigation' });

    const page = screen.getByRole('main').parentElement;
    expect(page).not.toHaveAttribute('inert');

    await user.click(open);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(page).toHaveAttribute('inert');
    expect(
      screen.getByRole('button', { name: 'Close navigation' }),
    ).toHaveFocus();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(page).not.toHaveAttribute('inert');
    expect(open).toHaveFocus();
  });

  it('closes the mobile drawer after navigating from it', async () => {
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));

    await user.click(
      within(screen.getByRole('dialog')).getByRole('link', { name: 'Events' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(heading('Events')).toBeInTheDocument();
  });

  it('closes the mobile drawer when the viewport reaches desktop width', async () => {
    const desktop = Object.assign(new EventTarget(), { matches: false });
    const matchMedia = vi.fn(() => desktop);
    vi.stubGlobal('matchMedia', matchMedia);
    const { user } = renderApp();
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 64rem)');

    act(() => {
      desktop.matches = true;
      desktop.dispatchEvent(
        Object.assign(new Event('change'), { matches: true }),
      );
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('closes the mobile drawer on history navigation', async () => {
    const { user, router } = renderApp();
    await user.click(screen.getByRole('link', { name: 'Events' }));
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));

    await act(() => router.navigate(-1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await act(() => router.navigate(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
