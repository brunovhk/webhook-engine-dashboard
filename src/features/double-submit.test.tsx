import { fireEvent, screen } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { expect, it } from 'vitest';
import { endpoint } from '../test/fixtures';
import { renderApp } from '../test/render';
import { API, fakeBackend, server } from '../test/server';

const probes = [
  ['send', '/playground', 'Send event', null, 'post', '/events'],
  [
    'rotate',
    `/endpoints/${endpoint.id}`,
    'Rotate',
    'Rotate secret',
    'post',
    '/endpoints/:id/rotate-secret',
  ],
  [
    'delete',
    `/endpoints/${endpoint.id}`,
    'Delete endpoint',
    'Delete',
    'delete',
    '/endpoints/:id',
  ],
  [
    'update',
    `/endpoints/${endpoint.id}/edit`,
    'Save changes',
    null,
    'patch',
    '/endpoints/:id',
  ],
  ['create', `/endpoints/new`, 'Create endpoint', null, 'post', '/endpoints'],
  [
    'batch replay',
    '/dlq',
    'Replay matching',
    'Batch replay',
    'post',
    '/dlq/replay',
  ],
] as const;

it.each(probes)(
  'sends %s once for two quick clicks',
  async (_n, path, button, opener, method, route) => {
    fakeBackend({ signedIn: true });
    server.use(
      http.get(`${API}/dlq`, () =>
        HttpResponse.json({
          data: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
      ),
    );
    let count = 0;
    server.use(
      http[method](`${API}${route}`, async () => {
        count += 1;
        await delay(100);
        return HttpResponse.json({ ...endpoint, secret: 'x', deliveries: 0 });
      }),
    );
    const { user } = renderApp(path);
    if (opener)
      await user.click(await screen.findByRole('button', { name: opener }));
    const target = await screen.findByRole('button', { name: button });
    if (path.endsWith('edit'))
      await user.type(screen.getByLabelText('Description (optional)'), '!');
    if (path.endsWith('new')) {
      await user.type(screen.getByLabelText('URL'), endpoint.url);
      await user.type(screen.getByLabelText('Event types'), 'a');
    }
    // Two clicks before TanStack Query has re-rendered anything.
    fireEvent.click(target);
    await Promise.resolve();
    await Promise.resolve();
    fireEvent.click(target);
    await delay(300);
    expect(count).toBe(1);
  },
);
