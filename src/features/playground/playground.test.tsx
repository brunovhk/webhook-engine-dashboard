import { fireEvent, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../../test/render';
import { API, apiError, fakeBackend, server } from '../../test/server';

const accepted = { id: 'evt-1', status: 'PENDING', deliveries: 2 } as const;

function acceptEvents(
  status = 202,
  data: { deliveries: number } = accepted,
  headers?: Record<string, string>,
) {
  const sent: { body: unknown; key: string | null }[] = [];
  server.use(
    http.post(`${API}/events`, async ({ request }) => {
      sent.push({
        body: await request.json(),
        key: request.headers.get('Idempotency-Key'),
      });
      return HttpResponse.json({ ...accepted, ...data }, { status, headers });
    }),
  );
  return sent;
}

const setPayload = (value: string) => {
  fireEvent.change(screen.getByLabelText('Payload (JSON object)'), {
    target: { value },
  });
};

async function open() {
  fakeBackend({ signedIn: true });
  const view = renderApp('/playground');
  await screen.findByRole('button', { name: 'Send event' });
  return view;
}

const send = () => screen.getByRole('button', { name: 'Send event' });

describe('sending a test event', () => {
  it('reports an accepted event', async () => {
    const sent = acceptEvents();
    const { user } = await open();

    await user.click(send());

    expect(await screen.findByText(/202 Accepted/)).toBeVisible();
    expect(screen.getByText('Deliveries: 2')).toBeVisible();
    expect(sent).toEqual([
      {
        body: {
          eventType: 'order.created',
          payload: { orderId: 'ord_123', total: 4200 },
        },
        key: null,
      },
    ]);
  });

  it('sends a generated key and tells a replay apart', async () => {
    const sent = acceptEvents(200, accepted, {
      'Idempotent-Replayed': 'true',
    });
    const { user } = await open();

    await user.click(screen.getByRole('button', { name: 'Generate key' }));
    await user.click(send());

    expect(await screen.findByText(/200 Replayed/)).toBeVisible();
    expect(sent[0]?.key).toMatch(/^demo-[0-9a-f]{16}$/);
  });

  it('reads events and metrics again afterwards', async () => {
    acceptEvents();
    const backend = fakeBackend({ signedIn: true });
    const { user, router } = renderApp('/');
    await screen.findByText('order.created');
    const events = backend.count('GET /events');
    const metrics = backend.count('GET /metrics');
    await router.navigate('/playground');

    await user.click(await screen.findByRole('button', { name: 'Send event' }));
    await screen.findByText(/202 Accepted/);
    // Still fresh by age, so only the invalidation makes them be read again.
    await router.navigate('/');

    await waitFor(() => {
      expect(backend.count('GET /events')).toBe(events + 1);
    });
    expect(backend.count('GET /metrics')).toBe(metrics + 1);
  });

  it('says when nothing is subscribed', async () => {
    acceptEvents(202, { deliveries: 0 });
    const { user } = await open();

    await user.click(send());

    expect(await screen.findByText(/No endpoint is subscribed/)).toBeVisible();
  });

  it('reports a conflicting key', async () => {
    const { user } = await open();
    server.use(
      http.post(`${API}/events`, () =>
        apiError(409, 'Idempotency-Key was already used'),
      ),
    );

    await user.click(send());

    expect(await screen.findByText(/409 Conflict/)).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('already used');
  });

  it('announces a rate limit', async () => {
    const { user } = await open();
    server.use(
      http.post(`${API}/events`, () =>
        apiError(429, 'Too many requests', { 'Retry-After': '30' }),
      ),
    );

    await user.click(send());

    expect(await screen.findByText(/Try again in 30s/)).toBeInTheDocument();
  });

  it.each([
    ['{ "a": ', /Invalid JSON/],
    ['[1]', /must be a JSON object/],
    ['{ "a": "\\u0000" }', /NUL/],
  ])('refuses the payload %s', async (payload, message) => {
    const sent = acceptEvents();
    const { user } = await open();

    setPayload(payload);
    await user.click(send());

    expect(await screen.findByText(message)).toBeVisible();
    expect(sent).toEqual([]);
  });

  it('refuses a malformed event type', async () => {
    const sent = acceptEvents();
    const { user } = await open();

    await user.type(screen.getByLabelText('Event type'), '..');
    await user.click(send());

    expect(await screen.findByText(/order\.created"/)).toBeVisible();
    expect(sent).toEqual([]);
  });

  it('formats the JSON', async () => {
    const { user } = await open();

    setPayload('{"a":1}');
    await user.click(screen.getByRole('button', { name: 'Format JSON' }));

    expect(screen.getByLabelText('Payload (JSON object)')).toHaveValue(
      '{\n  "a": 1\n}',
    );
  });
});

describe('signature verifier', () => {
  it('verifies a sample and forgets the verdict on a change', async () => {
    const { user } = await open();

    await user.click(
      screen.getByRole('button', { name: 'Fill with a sample' }),
    );
    expect(screen.getByLabelText('Signing secret')).toHaveAttribute(
      'type',
      'password',
    );
    await user.click(screen.getByRole('button', { name: 'Verify signature' }));
    expect(await screen.findByText('Signature matches.')).toBeVisible();

    await user.type(screen.getByLabelText('Raw body'), ' ');
    expect(screen.queryByText('Signature matches.')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Verify signature' }));
    expect(await screen.findByText(/does not match/)).toBeVisible();
  });

  it('verifies in the browser and sends nothing', async () => {
    const backend = fakeBackend({ signedIn: true });
    const { user } = renderApp('/playground');

    await user.click(
      await screen.findByRole('button', { name: 'Fill with a sample' }),
    );
    const before = backend.calls.length;
    await user.click(screen.getByRole('button', { name: 'Verify signature' }));

    expect(await screen.findByText('Signature matches.')).toBeVisible();
    expect(backend.calls).toHaveLength(before);
  });

  it('copies the consumer snippet', async () => {
    const { user } = await open();

    await user.click(screen.getByRole('button', { name: 'Copy snippet' }));

    expect(await navigator.clipboard.readText()).toContain(
      'export function verifyWebhook',
    );
  });

  it('says so when the timestamp is ahead of the clock', async () => {
    const { user } = await open();
    await user.click(
      screen.getByRole('button', { name: 'Fill with a sample' }),
    );

    await user.clear(screen.getByLabelText('X-Webhook-Signature'));
    await user.type(
      screen.getByLabelText('X-Webhook-Signature'),
      `t=${String(Math.floor(Date.now() / 1000) + 900)},v1=00`,
    );
    await user.click(screen.getByRole('button', { name: 'Verify signature' }));

    expect(await screen.findByText(/s in the future/)).toBeVisible();
  });
});
