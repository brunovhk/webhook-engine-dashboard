import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AppProviders } from '../app/providers';
import { routes } from '../app/router';

export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const view = render(
    <AppProviders queryRetryDelayMs={1}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...view, router, user: userEvent.setup() };
}

/** `renderApp` once the session check has let the visitor in. */
export async function renderSignedIn(path = '/') {
  const app = renderApp(path);
  await screen.findByRole('navigation', { name: 'Main' });
  return app;
}
