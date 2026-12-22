import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderSignedIn } from '../test/render';
import { fakeBackend } from '../test/server';

vi.mock('../features/dlq/DlqPage', () => ({
  DlqPage: () => {
    throw new Error('This page is broken');
  },
}));

describe('a page that fails', () => {
  it('leaves the navigation in place and can be left', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fakeBackend({ signedIn: true });
    const { user } = await renderSignedIn('/dlq');

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByRole('button', { name: 'Reload' })).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Playground' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Playground' }),
    ).toBeVisible();
  });
});
