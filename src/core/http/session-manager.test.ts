import { describe, expect, it, vi } from 'vitest';
import {
  createSessionManager,
  FAILURE_COOLDOWN_MS,
  REMOTE_SIGN_OUT_MS,
  type SessionTransport,
} from './session-manager';

const reply = (status: number, headers?: HeadersInit) =>
  Promise.resolve(new Response(null, { status, headers }));

function setup(transport: Partial<SessionTransport> = {}) {
  const start = vi.fn(transport.start ?? (() => reply(201)));
  const end = vi.fn(transport.end ?? (() => reply(204)));
  const probe = vi.fn(transport.probe ?? (() => reply(200)));
  const session = createSessionManager({ probe, start, end });
  return { probe, start, end, session };
}

/** A visitor who is already in: only they have a session renewed. */
async function admitted(transport: Partial<SessionTransport> = {}) {
  const tools = setup(transport);
  await tools.session.probe();
  return tools;
}

describe('session manager', () => {
  it('shares one renewal between concurrent callers', async () => {
    const { session, start } = await admitted();

    const results = await Promise.all([
      session.renew(),
      session.renew(),
      session.renew(),
    ]);

    expect(results).toEqual([true, true, true]);
    expect(start).toHaveBeenCalledTimes(1);
    expect(session.getState()).toEqual({ status: 'active' });
  });

  it('never asks again once the demo is disabled', async () => {
    const { session, start } = await admitted({ start: () => reply(404) });

    expect(await session.renew()).toBe(false);
    expect(await session.renew()).toBe(false);

    expect(session.getState().status).toBe('unavailable');
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('waits for Retry-After after a 429, also for manual requests', async () => {
    vi.useFakeTimers();
    const { session, start } = await admitted({
      start: () => reply(429, { 'Retry-After': '30' }),
    });

    await session.renew();
    vi.advanceTimersByTime(29_000);
    await session.renew();
    await session.startNew();

    expect(start).toHaveBeenCalledTimes(1);
    expect(session.getState().status).toBe('rate-limited');

    vi.advanceTimersByTime(1000);
    await session.renew();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
    ['a timeout', () => Promise.reject(new DOMException('t', 'TimeoutError'))],
    ['a 500', () => reply(500)],
    ['an empty 502', () => reply(502)],
  ])('cools down after %s', async (_name, failing) => {
    vi.useFakeTimers();
    const { session, start } = await admitted({ start: failing });

    expect(await session.renew()).toBe(false);
    expect(await session.renew()).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
    expect(session.getState().status).toBe('error');

    vi.advanceTimersByTime(FAILURE_COOLDOWN_MS);
    await session.renew();
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('does not renew after signing out, until asked to', async () => {
    const { session, start } = await admitted();

    await session.signOut();
    expect(await session.renew()).toBe(false);
    expect(session.getState().status).toBe('signed-out');
    expect(start).not.toHaveBeenCalled();

    expect(await session.startNew()).toBe(true);
    expect(session.getState().status).toBe('active');
  });

  it('logs out only after a renewal in flight has finished', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session, end } = await admitted({
      start: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const renewal = session.renew();
    const signOut = session.signOut();
    expect(session.getState().status).toBe('signing-out');
    expect(end).not.toHaveBeenCalled();

    finish(new Response(null, { status: 201 }));
    await Promise.all([renewal, signOut]);

    expect(await renewal).toBe(false);
    expect(end).toHaveBeenCalledTimes(1);
    expect(session.getState().status).toBe('signed-out');
  });

  it.each([
    ['403', () => reply(403)],
    ['500', () => reply(500)],
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ])('reports a logout that failed with %s', async (_name, failing) => {
    const { session } = await admitted({ end: failing });
    await session.renew();

    await session.signOut();

    expect(session.getState()).toEqual({
      status: 'active',
      signOutError: 'Sign out failed. Your session is still valid.',
    });
  });

  it.each([
    ['before any session', undefined],
    ['after a failed start', () => reply(502)],
  ])('does not claim a session %s', async (_name, start) => {
    const { session } = setup({ start, end: () => reply(502) });
    if (start) await session.startNew();

    await session.signOut();

    expect(session.getState()).toEqual({
      status: 'error',
      message: 'Sign out failed. Try again.',
      signOutFailed: true,
    });
  });

  it('ignores a second sign out and a new session while signing out', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session, start, end } = await admitted({
      end: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const first = session.signOut();
    await session.signOut();
    expect(await session.startNew()).toBe(false);
    await vi.waitFor(() => {
      expect(end).toHaveBeenCalled();
    });
    finish(new Response(null, { status: 204 }));
    await first;

    expect(end).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
  });
});

describe('access', () => {
  it('keeps out a visitor without a session, and never renews for them', async () => {
    const { session, start } = setup({ probe: () => reply(401) });

    await session.probe();

    expect(session.getAccess()).toEqual({ kind: 'out', reason: 'anonymous' });
    expect(await session.renew()).toBe(false);
    expect(start).not.toHaveBeenCalled();
  });

  it.each([
    ['a 500', () => reply(500)],
    ['a 429', () => reply(429)],
    ['a network failure', () => Promise.reject(new TypeError('offline'))],
  ])('decides nothing on %s', async (_name, failing) => {
    const { session } = setup({ probe: failing });

    await session.probe();

    expect(session.getAccess()).toEqual({ kind: 'probe-failed' });
  });

  it('drops a check that a sign out elsewhere overtook', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session } = setup({
      probe: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const check = session.probe();
    session.receive('signed-out');
    finish(new Response(null, { status: 200 }));
    await check;

    expect(session.getAccess()).toEqual({ kind: 'out', reason: 'signed-out' });
  });

  it('ends a session that arrives after another tab signed out', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session, end } = await admitted({
      start: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const renewal = session.renew();
    session.receive('signing-out');
    session.receive('signed-out');
    finish(new Response(null, { status: 201 }));

    expect(await renewal).toBe(false);
    expect(end).toHaveBeenCalledTimes(1);
    expect(session.getAccess().kind).toBe('out');
    expect(session.getState().status).toBe('signed-out');
  });

  it('recovers when the other tab goes silent midway', async () => {
    vi.useFakeTimers();
    const { session } = await admitted();

    session.receive('signing-out');
    expect(await session.renew()).toBe(false);
    vi.advanceTimersByTime(REMOTE_SIGN_OUT_MS);

    expect(session.getState().status).toBe('active');
  });

  it('carries on when the sign out elsewhere failed', async () => {
    const { session } = await admitted();

    session.receive('signing-out');
    session.receive('sign-out-failed');

    expect(session.getState()).toEqual({ status: 'active' });
    expect(session.getAccess()).toEqual({ kind: 'in' });
  });

  it('waits on another tab even if a session arrives meanwhile', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session, end } = await admitted({
      start: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const renewal = session.renew();
    session.receive('signing-out');
    finish(new Response(null, { status: 201 }));
    expect(await renewal).toBe(false);
    expect(session.getState().status).toBe('signing-out');

    session.receive('signed-out');

    expect(end).toHaveBeenCalledTimes(1);
    expect(session.getAccess().kind).toBe('out');
  });

  it('is decided by its own logout when two tabs sign out', async () => {
    vi.useFakeTimers();
    let finish: (response: Response) => void = () => undefined;
    const { session } = await admitted({
      end: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const own = session.signOut();
    session.receive('signing-out');
    session.receive('sign-out-failed');
    expect(session.getState().status).toBe('signing-out');

    await vi.advanceTimersByTimeAsync(0);
    finish(new Response(null, { status: 204 }));
    await own;
    await vi.advanceTimersByTimeAsync(REMOTE_SIGN_OUT_MS);

    expect(session.getState().status).toBe('signed-out');
  });

  it('stays out when another tab signs out before its logout fails', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session, end } = await admitted({
      end: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const own = session.signOut();
    session.receive('signed-out');
    await vi.waitFor(() => {
      expect(end).toHaveBeenCalled();
    });
    finish(new Response(null, { status: 500 }));
    await own;

    expect(session.getState().status).toBe('signed-out');
    expect(session.getAccess().kind).toBe('out');
  });

  it('asks again for a visitor who enters while an old renewal runs', async () => {
    const finishes: ((response: Response) => void)[] = [];
    const { session, start } = await admitted({
      start: () =>
        new Promise((resolve) => {
          finishes.push(resolve);
        }),
    });

    const old = session.renew();
    session.receive('signed-out');
    const entering = session.startNew();
    finishes[0]?.(new Response(null, { status: 201 }));
    expect(await old).toBe(false);
    await vi.waitFor(() => {
      expect(start).toHaveBeenCalledTimes(2);
    });
    finishes[1]?.(new Response(null, { status: 201 }));

    expect(await entering).toBe(true);
    expect(session.getAccess()).toEqual({ kind: 'in' });
  });

  it('hears the outcome after finding no session mid sign out', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session } = setup({
      probe: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const check = session.probe();
    session.receive('signing-out');
    finish(new Response(null, { status: 401 }));
    await check;
    session.receive('signed-out');

    expect(session.getState().status).toBe('signed-out');
    expect(await session.startNew()).toBe(true);
  });

  it('stays signing out when the check answers midway', async () => {
    let finish: (response: Response) => void = () => undefined;
    const { session, start } = setup({
      probe: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });

    const check = session.probe();
    session.receive('signing-out');
    finish(new Response(null, { status: 200 }));
    await check;

    expect(session.getState().status).toBe('signing-out');
    expect(await session.renew()).toBe(false);
    expect(start).not.toHaveBeenCalled();

    session.receive('sign-out-failed');
    expect(session.getState()).toEqual({ status: 'active' });
  });

  it.each([
    ['a rate limit', () => reply(429, { 'Retry-After': '30' }), 'rate-limited'],
    ['an error', () => reply(500), 'error'],
  ])(
    'keeps %s when the sign out elsewhere fails',
    async (_name, start, status) => {
      const { session } = await admitted({ start });
      await session.renew();

      session.receive('signing-out');
      session.receive('sign-out-failed');

      expect(session.getState().status).toBe(status);
    },
  );
});
