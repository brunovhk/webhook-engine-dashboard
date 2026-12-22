import { act, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSignedIn } from '../test/render';
import { fakeBackend } from '../test/server';

const heading = (name: string) =>
  screen.getByRole('heading', { level: 1, name });

describe('AppShell', () => {
  beforeEach(() => {
    fakeBackend({ signedIn: true });
  });

  it('renders the navigation, header and overview page', async () => {
    await renderSignedIn();

    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getAllByRole('link')).toHaveLength(5);
    expect(
      screen.getByRole('button', { name: 'Demo session' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeInTheDocument();
  });

  it.each(['Endpoints', 'Events', 'DLQ', 'Playground', 'Overview'])(
    'navigates to %s and marks it as current',
    async (label) => {
      const { user } = await renderSignedIn(
        label === 'Overview' ? '/dlq' : '/',
      );

      await user.click(screen.getByRole('link', { name: label }));

      expect(
        await screen.findByRole('heading', { level: 1, name: label }),
      ).toBeInTheDocument();
      expect(screen.getByRole('link', { name: label })).toHaveAttribute(
        'aria-current',
        'page',
      );
    },
  );

  it('shows a not found page for unknown routes', async () => {
    await renderSignedIn('/nope');

    expect(heading('Page not found')).toBeInTheDocument();
  });

  it('closes the mobile drawer on Escape and restores focus', async () => {
    const { user } = await renderSignedIn();
    const open = screen.getByRole('button', { name: 'Open navigation' });

    const page = screen.getByRole('main').parentElement?.parentElement;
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
    const { user } = await renderSignedIn();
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
    const { user } = await renderSignedIn();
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
    const { user, router } = await renderSignedIn();
    await user.click(screen.getByRole('link', { name: 'Events' }));
    await user.click(screen.getByRole('button', { name: 'Open navigation' }));

    await act(() => router.navigate(-1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await act(() => router.navigate(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
