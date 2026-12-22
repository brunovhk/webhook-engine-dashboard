import { expect, test, uniqueType } from './fixtures';

// The browser always sends the right Origin, so these use plain requests.
test('the backend still sees the Origin through the proxy', async ({
  request,
  baseURL,
}) => {
  const session = await request.post('/api/auth/demo-session');
  expect(session.status()).toBe(201);
  const send = (origin: string) =>
    request.post('/api/events', {
      headers: { Origin: origin },
      data: { eventType: uniqueType(), payload: {} },
    });

  expect((await send('http://evil.example')).status()).toBe(403);
  expect((await send(new URL(baseURL ?? '').origin)).status()).toBe(202);
});

test('the proxy passes API errors through and hides Swagger', async ({
  request,
}) => {
  const missing = await request.get('/api/no-such-route');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['content-type']).toContain('application/json');

  expect((await request.get('/api/docs')).status()).toBe(404);
  expect((await request.get('/api/docs-json')).status()).toBe(404);
});
